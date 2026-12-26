"""Prepare a loopback VelaTerm service over an authenticated SSH connection.

Uses only Python's standard library. Installation verifies minisign using OpenSSL
Ed25519 and hashlib BLAKE2b, matching the desktop's pinned updater key.
"""
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import platform
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile

VERSION = "0.3.11"
# Same two-line minisign public key as src-tauri/src/server_supply.rs.
PUBLIC_KEY_FILE = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDg3QkY3RjE5NjU5NEIzN0YKUldSL3M1UmxHWCsvaDF4bkdReURmL2FLV2ZRbDU1V0xyRGV0dHZwQnBibWxPU3pGdXRjc2x4eCsK"
ROOT = Path.home() / ".velaterm"
TRUSTED_ORIGINS = ("https://dl.velaterm.com/", "https://dl.velaterm.cn/")
LOCK_STALE_SECONDS = 300
MAX_UNPACKED_BYTES = 512 * 1024 * 1024
# Loopback probes bypass system proxies; external artifact downloads respect environment proxies.
LOCAL_HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


class BootstrapError(RuntimeError):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def is_trusted_url(url):
    return isinstance(url, str) and any(url.startswith(prefix) for prefix in TRUSTED_ORIGINS)


def rewrite_origin(url, region):
    target = "https://dl.velaterm.cn/" if region == "cn" else "https://dl.velaterm.com/"
    for prefix in TRUSTED_ORIGINS:
        if url.startswith(prefix):
            return target + url[len(prefix):]
    return url


def fetch(url, limit=256 * 1024 * 1024):
    if not is_trusted_url(url):
        raise ValueError("Untrusted artifact URL")
    with urllib.request.urlopen(url, timeout=120) as response:
        if not is_trusted_url(response.url):
            raise ValueError("Untrusted download redirect")
        body = response.read(limit + 1)
        if len(body) > limit:
            raise ValueError("Artifact exceeds size limit")
        return body


def fetch_with_region(url, region="global", limit=256 * 1024 * 1024):
    primary = rewrite_origin(url, region)
    fallback_region = "global" if region == "cn" else "cn"
    secondary = rewrite_origin(url, fallback_region)
    try:
        return fetch(primary, limit=limit)
    except (urllib.error.URLError, OSError, TimeoutError):
        if secondary == primary:
            raise
        return fetch(secondary, limit=limit)


def verify(data, entry):
    if hashlib.sha256(data).hexdigest() != entry["sha256"]:
        raise ValueError("Artifact SHA-256 mismatch")
    key = base64.b64decode(base64.b64decode(PUBLIC_KEY_FILE).decode().splitlines()[1])
    lines = base64.b64decode(entry["signature"]).decode().splitlines()
    signature = base64.b64decode(lines[1])
    if len(key) != 42 or len(signature) != 74 or signature[2:10] != key[2:10]:
        raise ValueError("Invalid minisign key or signature")
    if signature[:2] == b"ED":
        message = hashlib.blake2b(data).digest()
    elif signature[:2] == b"Ed":
        message = data
    else:
        raise ValueError("Unsupported minisign algorithm")
    openssl = shutil.which("openssl")
    if not openssl:
        raise BootstrapError("OPENSSL_REQUIRED", "Automatic setup requires OpenSSL with Ed25519 support on the remote host")
    with tempfile.TemporaryDirectory() as tmp:
        directory = Path(tmp)
        # SubjectPublicKeyInfo for Ed25519 (RFC 8410).
        (directory / "key.der").write_bytes(bytes.fromhex("302a300506032b6570032100") + key[10:])
        (directory / "signature").write_bytes(signature[10:])
        (directory / "message").write_bytes(message)
        result = subprocess.run([openssl, "pkeyutl", "-verify", "-pubin", "-keyform", "DER", "-inkey", str(directory / "key.der"), "-rawin", "-in", str(directory / "message"), "-sigfile", str(directory / "signature")], capture_output=True)
        if result.returncode:
            raise ValueError("Artifact signature verification failed; OpenSSL must support Ed25519")


def unpack_zip_binary(zip_data, expected_name):
    with zipfile.ZipFile(io.BytesIO(zip_data)) as archive:
        members = [info for info in archive.infolist() if not info.is_dir()]
        if len(members) != 1:
            raise ValueError("Unexpected archive layout")
        member = members[0]
        if member.file_size > MAX_UNPACKED_BYTES:
            raise ValueError("Unpacked binary exceeds size limit")
        filename = Path(member.filename).name
        if "/" in member.filename or "\\" in member.filename or filename != expected_name:
            raise ValueError("Unexpected archive entry name")
        with archive.open(member, "r") as stream:
            data = stream.read(MAX_UNPACKED_BYTES + 1)
            if len(data) > MAX_UNPACKED_BYTES:
                raise ValueError("Unpacked binary exceeds size limit")
            return data


def normalize_record(raw):
    if not isinstance(raw, dict):
        return None
    port = raw.get("controlPort") if "controlPort" in raw else raw.get("port")
    password = raw.get("controlPassword") if "controlPassword" in raw else raw.get("password")
    pid = raw.get("pid")
    if not isinstance(port, int) or not 0 < port < 65536 or not isinstance(password, str) or not password:
        return None
    return {"port": port, "password": password, "pid": pid if isinstance(pid, int) and pid > 0 else None}


def pid_alive(pid):
    if not isinstance(pid, int) or pid <= 0:
        return True
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    except OSError:
        return True


def alive(record):
    try:
        normalized = normalize_record(record)
        if not normalized:
            return False
        if not pid_alive(normalized["pid"]):
            return False
        port = normalized["port"]
        with LOCAL_HTTP.open("http://127.0.0.1:%d/api/mode" % port, timeout=2) as mode_resp:
            if getattr(mode_resp, "status", 200) != 200:
                return False
        request = urllib.request.Request("http://127.0.0.1:%d/api/login" % port, data=json.dumps({"password": normalized["password"]}).encode(), headers={"Content-Type": "application/json"})
        with LOCAL_HTTP.open(request, timeout=3) as response:
            return bool(json.load(response).get("token"))
    except (OSError, ValueError, KeyError):
        return False


def acquire_lock(lock_dir):
    meta_path = lock_dir / "meta.json"
    now = time.time()
    try:
        lock_dir.mkdir()
    except FileExistsError:
        stale = False
        try:
            meta = json.loads(meta_path.read_text())
            ts = float(meta.get("ts", 0))
            holder_pid = meta.get("pid")
            if now - ts > LOCK_STALE_SECONDS or (isinstance(holder_pid, int) and holder_pid > 0 and not pid_alive(holder_pid)):
                stale = True
        except (OSError, ValueError, TypeError):
            try:
                stale = (now - lock_dir.stat().st_mtime) > LOCK_STALE_SECONDS
            except OSError:
                stale = True
        if stale:
            shutil.rmtree(lock_dir, ignore_errors=True)
            try:
                lock_dir.mkdir()
            except FileExistsError:
                raise BootstrapError("LOCK_BUSY", "Another service setup is currently in progress; please retry in a moment")
        else:
            raise BootstrapError("LOCK_BUSY", "Another service setup is currently in progress; please retry in a moment")
    try:
        meta_path.write_text(json.dumps({"pid": os.getpid(), "ts": now}))
    except OSError:
        pass


def release_lock(lock_dir):
    shutil.rmtree(lock_dir, ignore_errors=True)


def parse_args(argv):
    allow_install = "--install" in argv
    region = "global"
    for i, arg in enumerate(argv):
        if arg == "--region" and i + 1 < len(argv):
            candidate = argv[i + 1].strip().lower()
            if candidate in ("cn", "global"):
                region = candidate
        elif arg.startswith("--region="):
            candidate = arg.split("=", 1)[1].strip().lower()
            if candidate in ("cn", "global"):
                region = candidate
    return allow_install, region


def download_verified_binary(entry, binary_name, region):
    zip_url = entry.get("zip_url")
    zip_sha = entry.get("zip_sha256")
    zip_sig = entry.get("zip_signature")
    if isinstance(zip_url, str) and zip_url and isinstance(zip_sha, str) and zip_sha and isinstance(zip_sig, str) and zip_sig:
        zip_data = fetch_with_region(zip_url, region=region)
        verify(zip_data, {"sha256": zip_sha, "signature": zip_sig})
        bin_data = unpack_zip_binary(zip_data, binary_name)
        verify(bin_data, entry)
        return bin_data
    data = fetch_with_region(entry["url"], region=region)
    verify(data, entry)
    return data


def prepare(allow_install, region="global"):
    system = platform.system()
    if system == "Darwin":
        app_support = Path.home() / "Library/Application Support"
        desktop = app_support / "io.vlinx.vlxterm.release"
        server_dir = app_support / "io.vlinx.vlxterm.server"
        oskey = "darwin"
    elif system == "Windows":
        appdata = Path(os.environ["APPDATA"])
        desktop = appdata / "io.vlinx.vlxterm.release"
        server_dir = appdata / "io.vlinx.vlxterm.server"
        oskey = "windows"
    elif system == "Linux":
        xdg = Path(os.environ.get("XDG_DATA_HOME", str(Path.home() / ".local/share")))
        desktop = xdg / "io.vlinx.vlxterm.release"
        server_dir = xdg / "io.vlinx.vlxterm.server"
        oskey = "linux"
    else:
        raise BootstrapError("UNSUPPORTED_OS", "The remote operating system is not supported for automatic setup")

    candidates = [
        server_dir / "daemon.json",
        desktop / "vlx-local-link.json",
        desktop / "daemon.json",
        ROOT / "data" / "daemon.json",
        ROOT / "run.json",
        ROOT / "mobile-run.json",
    ]
    for path in candidates:
        try:
            raw = json.loads(path.read_text())
            normalized = normalize_record(raw)
            if normalized and alive(normalized):
                return {"port": normalized["port"], "password": normalized["password"], "source": "existing"}
        except (OSError, ValueError):
            pass

    if not allow_install:
        raise BootstrapError("SERVICE_NOT_RUNNING", "No running VelaTerm service was found; enable automatic service setup or specify a service port")

    arch = {"arm64": "aarch64", "aarch64": "aarch64", "AMD64": "x86_64", "x86_64": "x86_64"}.get(platform.machine())
    if not arch:
        raise BootstrapError("UNSUPPORTED_ARCH", "The remote CPU architecture is not supported for automatic setup")

    manifest_base = "https://dl.velaterm.cn" if region == "cn" else "https://dl.velaterm.com"
    manifest = json.loads(fetch_with_region("%s/server/%s/server-manifest.json" % (manifest_base, VERSION), region=region, limit=1024 * 1024))
    if manifest.get("version") != VERSION:
        raise BootstrapError("MANIFEST_MISMATCH", "Remote service release verification failed")
    entry = manifest["platforms"][oskey + "-" + arch]
    binary_name = "vela-server.exe" if system == "Windows" else "vela-server"
    binary = ROOT / "versions" / VERSION / binary_name
    data = None
    if binary.exists():
        try:
            cached = binary.read_bytes()
            verify(cached, entry)
            data = cached
        except ValueError:
            data = None
    if data is None:
        data = download_verified_binary(entry, binary_name, region)
    binary.parent.mkdir(parents=True, exist_ok=True)
    if not binary.exists() or binary.read_bytes() != data:
        staging = binary.with_name(".mobile-" + secrets.token_hex(8))
        staging.write_bytes(data)
        staging.chmod(0o700)
        staging.replace(binary)

    # Preserve a previously allocated service port whenever it is still available.
    config_path = ROOT / "mobile-service.json"
    try:
        config = json.loads(config_path.read_text())
        port = int(config["port"])
        if not 10000 <= port <= 49151:
            raise ValueError("invalid port")
    except (OSError, ValueError, KeyError):
        port = 0
    for _ in range(100):
        port = port or secrets.randbelow(39152) + 10000
        with socket.socket() as listener:
            try:
                listener.bind(("127.0.0.1", port))
                break
            except OSError:
                port = 0
    if not port:
        raise BootstrapError("NO_FREE_PORT", "No available local port was found on the remote host")
    config_path.write_text(json.dumps({"port": port}))
    config_path.chmod(0o600)
    password = secrets.token_hex(32)
    data_dir = desktop if (desktop / "vlx-term.db").exists() else ROOT / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    environment = dict(os.environ, VELA_SERVE_PASSWORD=password)
    options = {"creationflags": subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_BREAKAWAY_FROM_JOB} if system == "Windows" else {"start_new_session": True}
    with (ROOT / "mobile-server.log").open("ab") as log:
        process = subprocess.Popen([str(binary), "--serve", "--local-http", "--port", str(port), "--data-dir", str(data_dir), "--mirror", "0"], stdin=subprocess.DEVNULL, stdout=log, stderr=log, env=environment, **options)
    record = {"pid": process.pid, "port": port, "password": password, "version": VERSION}
    state = ROOT / "mobile-run.json"
    state.write_text(json.dumps(record))
    state.chmod(0o600)
    for _ in range(30):
        if alive(record):
            return {"port": port, "password": password, "source": "prepared"}
        if process.poll() is not None:
            raise BootstrapError("SERVICE_EXITED", "The remote VelaTerm service exited unexpectedly during startup")
        time.sleep(1)
    raise BootstrapError("SERVICE_TIMEOUT", "The remote VelaTerm service did not become ready in time")


if __name__ == "__main__":
    try:
        os.umask(0o077)
        ROOT.mkdir(mode=0o700, exist_ok=True)
        lock = ROOT / "mobile-bootstrap.lock"
        acquire_lock(lock)
        try:
            allow_install, region = parse_args(sys.argv[1:])
            print(json.dumps(prepare(allow_install, region=region)))
        finally:
            release_lock(lock)
    except BootstrapError as error:
        print(json.dumps({"error": str(error), "errorCode": error.code}))
    except Exception:
        print(json.dumps({"error": "Remote service preparation failed; please retry or configure the service manually", "errorCode": "PREPARE_FAILED"}))
        # The SSH wire protocol reports sanitized errors in JSON, including on Windows shells.
        # Both native clients must reject an error object before opening a tunnel.
