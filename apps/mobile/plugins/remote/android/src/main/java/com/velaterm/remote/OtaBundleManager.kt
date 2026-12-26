package com.velaterm.remote

import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.util.Log
import com.getcapacitor.Bridge
import com.getcapacitor.JSObject
import org.json.JSONObject
import java.io.File
import java.lang.ref.WeakReference
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

/**
 * Self-hosted ECDSA P-256 signed incremental OTA bundle manager for Android.
 * - Resolves the active verified OTA directory before BridgeActivity.super.onCreate.
 * - Clears old OTA bundles automatically whenever the native APK fingerprint changes.
 * - Verifies ECDSA P-256 signatures and SHA-256 hashes, reusing identical local files from
 *   the active bundle, built-in `assets/public/`, and built-in bootstrap `assets/`.
 * - Enforces a 12-second boot watchdog that rolls back to built-in `public` on startup failure.
 */
class OtaBundleManager private constructor(context: Context) {
    private val appContext: Context = context.applicationContext
    private val stateLock = Any()
    private val syncBusy = AtomicBoolean(false)
    private val mainHandler = Handler(Looper.getMainLooper())
    private var bridgeRef: WeakReference<Bridge>? = null
    private var watchdogRunnable: Runnable? = null

    private val otaRoot: File
        get() = File(appContext.filesDir, "ota").apply { mkdirs() }

    private val bundlesRoot: File
        get() = File(otaRoot, "bundles").apply { mkdirs() }

    private val stagingRoot: File
        get() = File(otaRoot, "staging").apply { mkdirs() }

    private val stateFile: File
        get() = File(otaRoot, "state.json")

    private data class PersistedState(
        val binaryFingerprint: String,
        var activeVersion: String? = null,
        var pendingVersion: String? = null,
        var rolledBackVersion: String? = null,
        var bootFailCount: Int = 0,
    )

    internal data class ManifestFile(
        val path: String,
        val size: Long,
        val sha256: String,
    )

    internal data class RemoteManifest(
        val bundleVersion: String,
        val minNativeVersion: String,
        val signature: String,
        val files: List<ManifestFile>,
    )

    val nativeVersion: String
        get() = runCatching {
            appContext.packageManager.getPackageInfo(appContext.packageName, 0).versionName ?: "0.1.3"
        }.getOrDefault("0.1.3")

    private val builtInContentVersion: String
        get() = normalizeThreePartVersion(nativeVersion)

    private val binaryFingerprint: String
        get() = runCatching {
            val pkg = appContext.packageManager.getPackageInfo(appContext.packageName, 0)
            val code = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pkg.longVersionCode
            } else {
                @Suppress("DEPRECATION")
                pkg.versionCode.toLong()
            }
            "${pkg.versionName ?: "0.1.3"}+$code"
        }.getOrDefault("0.1.3+0")

    fun attachBridge(bridge: Bridge?) {
        synchronized(stateLock) {
            bridgeRef = bridge?.let { WeakReference(it) }
        }
    }

    /** Reads an active verified OTA bootstrap resource if present; returns null to fall back to APK assets. */
    fun readBootstrapText(name: String): String? {
        if (!isSafeRelativePath(name)) return null
        val active = synchronized(stateLock) { loadStateLocked().activeVersion } ?: return null
        val file = File(File(File(bundlesRoot, active), "bootstrap"), name)
        if (!file.isFile) return null
        return runCatching { file.readText(StandardCharsets.UTF_8) }.getOrNull()
    }

    /** Called synchronously before MainActivity.super.onCreate to select the startup OTA bundle directory. */
    fun resolveBootBundleDir(): File? = synchronized(stateLock) {
        val state = loadStateLocked()

        val pending = state.pendingVersion
        if (!pending.isNullOrBlank()) {
            val pendingDir = File(bundlesRoot, pending)
            if (hasValidEntryHtml(pendingDir)) {
                state.activeVersion = pending
                state.pendingVersion = null
                state.bootFailCount = 0
            } else {
                state.pendingVersion = null
            }
            saveStateLocked(state)
        }

        val active = state.activeVersion ?: return null
        val activeDir = File(bundlesRoot, active)
        if (!hasValidEntryHtml(activeDir) || state.bootFailCount >= MAX_BOOT_FAILURES) {
            Log.e(TAG, "OTA rollback triggered on boot for version $active (fails=${state.bootFailCount})")
            state.rolledBackVersion = active
            state.activeVersion = null
            state.bootFailCount = 0
            saveStateLocked(state)
            activeDir.deleteRecursively()
            return null
        }

        state.bootFailCount += 1
        saveStateLocked(state)
        armWatchdogLocked(active)
        return activeDir
    }

    fun confirmBoot() {
        synchronized(stateLock) {
            watchdogRunnable?.let { mainHandler.removeCallbacks(it) }
            watchdogRunnable = null
            val state = loadStateLocked()
            if (state.bootFailCount != 0) {
                state.bootFailCount = 0
                saveStateLocked(state)
            }
        }
    }

    fun statusPayload(): JSObject {
        val state = synchronized(stateLock) { loadStateLocked() }
        val contentVer = state.activeVersion ?: builtInContentVersion
        return JSObject()
            .put("supported", true)
            .put("nativeVersion", nativeVersion)
            .put("contentVersion", contentVer)
            .put("activeBundleVersion", state.activeVersion ?: JSONObject.NULL)
            .put("pendingBundleVersion", state.pendingVersion ?: JSONObject.NULL)
            .put("rolledBackVersion", state.rolledBackVersion ?: JSONObject.NULL)
    }

    fun applyPendingBundleOnMain(): JSObject {
        val targetDir: File
        val targetVer: String
        val bridge: Bridge?
        synchronized(stateLock) {
            val state = loadStateLocked()
            val pending = state.pendingVersion
            if (pending.isNullOrBlank()) {
                return JSObject()
                    .put("applied", false)
                    .put("activeBundleVersion", state.activeVersion ?: JSONObject.NULL)
            }
            val dir = File(bundlesRoot, pending)
            val b = bridgeRef?.get()
            if (!hasValidEntryHtml(dir) || b == null) {
                state.pendingVersion = null
                saveStateLocked(state)
                return JSObject().put("applied", false)
            }
            state.activeVersion = pending
            state.pendingVersion = null
            state.bootFailCount = 1
            saveStateLocked(state)
            armWatchdogLocked(pending)
            pruneUnusedBundlesLocked(setOf(pending))
            targetDir = dir
            targetVer = pending
            bridge = b
        }
        mainHandler.post {
            bridge?.setServerBasePath(targetDir.absolutePath)
        }
        return JSObject()
            .put("applied", true)
            .put("activeBundleVersion", targetVer)
    }

    fun syncBundle(
        baseUrls: List<String>,
        onProgress: ((JSObject) -> Unit)? = null,
    ): JSObject {
        val validBases = baseUrls
            .map { it.trim().trimEnd('/') }
            .filter { isTrustedBaseUrl(it) }
        if (validBases.isEmpty()) {
            return JSObject().put("status", "skipped")
        }
        if (!syncBusy.compareAndSet(false, true)) {
            return JSObject().put("status", "busy")
        }
        val pool = Executors.newFixedThreadPool(4)
        try {
            var fetched: Pair<RemoteManifest, String>? = null
            var lastReason = "manifest_unavailable"
            for (base in validBases) {
                val conn = URL("$base/manifest.json").openConnection() as HttpURLConnection
                try {
                    conn.connectTimeout = 12_000
                    conn.readTimeout = 15_000
                    conn.useCaches = false
                    conn.setRequestProperty("Cache-Control", "no-cache")
                    val code = conn.responseCode
                    if (code == 404) {
                        lastReason = "none"
                        continue
                    }
                    if (code !in 200..299) {
                        lastReason = "http_$code"
                        continue
                    }
                    val text = conn.inputStream.bufferedReader(StandardCharsets.UTF_8).use { it.readText() }
                    val parsed = parseManifest(JSONObject(text))
                    if (parsed == null) {
                        return JSObject().put("status", "invalid_manifest")
                    }
                    fetched = parsed to base
                    break
                } catch (_: Exception) {
                    lastReason = "network_error"
                    continue
                } finally {
                    conn.disconnect()
                }
            }

            val pair = fetched ?: return if (lastReason == "none") {
                JSObject().put("status", "none")
            } else {
                JSObject().put("status", "error").put("reason", lastReason)
            }
            val (manifest, activeBase) = pair

            if (!isSafeVersion(manifest.bundleVersion) ||
                !isSafeVersion(manifest.minNativeVersion) ||
                manifest.files.isEmpty()
            ) {
                return JSObject().put("status", "invalid_manifest")
            }

            if (!isVersionCompatible(nativeVersion, manifest.minNativeVersion)) {
                return JSObject()
                    .put("status", "incompatible_native")
                    .put("bundleVersion", manifest.bundleVersion)
                    .put("minNativeVersion", manifest.minNativeVersion)
            }

            val snapshot = synchronized(stateLock) { loadStateLocked() }
            if (manifest.bundleVersion == snapshot.activeVersion || manifest.bundleVersion == snapshot.pendingVersion) {
                return JSObject().put("status", "up_to_date").put("bundleVersion", manifest.bundleVersion)
            }
            if (manifest.bundleVersion == snapshot.rolledBackVersion) {
                return JSObject().put("status", "rolled_back").put("bundleVersion", manifest.bundleVersion)
            }

            val currentEffective = listOfNotNull(builtInContentVersion, snapshot.activeVersion, snapshot.pendingVersion)
                .fold(builtInContentVersion) { acc, candidate ->
                    if (compareVersions(candidate, acc) > 0) candidate else acc
                }
            if (compareVersions(manifest.bundleVersion, currentEffective) <= 0) {
                return JSObject().put("status", "up_to_date").put("bundleVersion", manifest.bundleVersion)
            }

            if (!verifySignature(manifest, DEFAULT_PUBLIC_KEY_SPKI_B64)) {
                Log.e(TAG, "OTA signature verification failed for ${manifest.bundleVersion}")
                return JSObject().put("status", "invalid_signature").put("bundleVersion", manifest.bundleVersion)
            }

            if (manifest.files.none { it.path == "index.html" } ||
                manifest.files.any { !isSafeRelativePath(it.path) || it.size < 0 || it.sha256.length != 64 }
            ) {
                return JSObject().put("status", "invalid_manifest")
            }

            if (snapshot.activeVersion == null && builtInAssetsMatchAll(manifest.files)) {
                return JSObject().put("status", "up_to_date").put("bundleVersion", manifest.bundleVersion)
            }

            val stageDir = File(stagingRoot, manifest.bundleVersion)
            val finalDir = File(bundlesRoot, manifest.bundleVersion)
            stageDir.deleteRecursively()
            stageDir.mkdirs()

            val activeDir = snapshot.activeVersion?.let { File(bundlesRoot, it) }

            val downloadFiles = mutableListOf<ManifestFile>()
            for (f in manifest.files) {
                if (!tryReuseLocalFile(f, activeDir, stageDir)) {
                    downloadFiles.add(f)
                }
            }

            if (downloadFiles.isNotEmpty()) {
                val totalBytes = downloadFiles.sumOf { it.size }.coerceAtLeast(1L)
                val totalFiles = downloadFiles.size
                val completedBytes = AtomicLong(0L)
                val completedFiles = AtomicInteger(0)
                val lastEmitMs = AtomicLong(0L)

                fun emitProgress(ratio: Double, force: Boolean) {
                    if (onProgress == null) return
                    val now = System.currentTimeMillis()
                    val prev = lastEmitMs.get()
                    if (!force && (now - prev < 60L || !lastEmitMs.compareAndSet(prev, now))) {
                        return
                    }
                    if (force) lastEmitMs.set(now)
                    onProgress(
                        JSObject()
                            .put("stage", "downloading")
                            .put("bundleVersion", manifest.bundleVersion)
                            .put("progress", ratio.coerceIn(0.0, 1.0))
                            .put("completedBytes", completedBytes.get().coerceAtMost(totalBytes))
                            .put("totalBytes", totalBytes)
                            .put("completedFiles", completedFiles.get().coerceAtMost(totalFiles))
                            .put("totalFiles", totalFiles),
                    )
                }

                emitProgress(0.0, force = true)
                val futures = downloadFiles.map { f ->
                    pool.submit(Callable {
                        var reportedForFile = 0L
                        downloadFile(f, activeBase, stageDir) { chunkBytes ->
                            val remaining = (f.size - reportedForFile).coerceAtLeast(0L)
                            val delta = chunkBytes.toLong().coerceAtMost(remaining)
                            if (delta > 0L) {
                                reportedForFile += delta
                                val done = completedBytes.addAndGet(delta)
                                val ratio = (done.toDouble() / totalBytes.toDouble()).coerceAtMost(0.99)
                                emitProgress(ratio, force = false)
                            }
                        }
                        val leftover = (f.size - reportedForFile).coerceAtLeast(0L)
                        val done = if (leftover > 0L) completedBytes.addAndGet(leftover) else completedBytes.get()
                        val filesDone = completedFiles.incrementAndGet()
                        val ratio = (done.toDouble() / totalBytes.toDouble()).coerceAtMost(0.99)
                        emitProgress(ratio, force = filesDone >= totalFiles)
                    })
                }
                for (future in futures) {
                    future.get()
                }
                completedBytes.set(totalBytes)
                completedFiles.set(totalFiles)
                emitProgress(1.0, force = true)
            }

            for (shim in listOf("cordova.js", "cordova_plugins.js")) {
                val dst = File(stageDir, shim)
                if (!dst.exists()) {
                    copyAssetIfPresent("public/$shim", dst)
                }
            }

            if (!hasValidEntryHtml(stageDir)) {
                stageDir.deleteRecursively()
                return JSObject().put("status", "error").put("reason", "missing_index")
            }

            finalDir.deleteRecursively()
            if (!stageDir.renameTo(finalDir)) {
                stageDir.copyRecursively(finalDir, overwrite = true)
                stageDir.deleteRecursively()
            }

            synchronized(stateLock) {
                val nextState = loadStateLocked()
                nextState.pendingVersion = manifest.bundleVersion
                saveStateLocked(nextState)
                val keep = setOfNotNull(nextState.activeVersion, nextState.pendingVersion)
                pruneUnusedBundlesLocked(keep)
            }

            return JSObject()
                .put("status", "downloaded")
                .put("bundleVersion", manifest.bundleVersion)
        } catch (e: Exception) {
            Log.e(TAG, "OTA syncBundle failed", e)
            return JSObject().put("status", "error").put("reason", "sync_failed")
        } finally {
            pool.shutdownNow()
            syncBusy.set(false)
        }
    }

    private fun armWatchdogLocked(expectedVersion: String) {
        watchdogRunnable?.let { mainHandler.removeCallbacks(it) }
        val r = Runnable { handleWatchdogTimeout(expectedVersion) }
        watchdogRunnable = r
        mainHandler.postDelayed(r, WATCHDOG_MS)
    }

    private fun handleWatchdogTimeout(expectedVersion: String) {
        var bridgeToReload: Bridge? = null
        synchronized(stateLock) {
            val state = loadStateLocked()
            if (state.activeVersion == expectedVersion && state.bootFailCount > 0) {
                Log.e(TAG, "OTA 12s watchdog timeout; rolling back $expectedVersion to built-in assets/public")
                val brokenDir = File(bundlesRoot, expectedVersion)
                state.rolledBackVersion = expectedVersion
                state.activeVersion = null
                state.bootFailCount = 0
                saveStateLocked(state)
                brokenDir.deleteRecursively()
                bridgeToReload = bridgeRef?.get()
            }
            watchdogRunnable = null
        }
        bridgeToReload?.setServerAssetPath("public")
    }

    private fun loadStateLocked(): PersistedState {
        val fp = binaryFingerprint
        if (stateFile.isFile) {
            runCatching {
                val j = JSONObject(stateFile.readText(StandardCharsets.UTF_8))
                val savedFp = j.optString("binaryFingerprint", "")
                if (savedFp == fp) {
                    return PersistedState(
                        binaryFingerprint = fp,
                        activeVersion = j.optNullableVersion("activeVersion"),
                        pendingVersion = j.optNullableVersion("pendingVersion"),
                        rolledBackVersion = j.optNullableVersion("rolledBackVersion"),
                        bootFailCount = j.optInt("bootFailCount", 0),
                    )
                }
                // Native APK upgraded: wipe outdated OTA bundles cleanly.
                bundlesRoot.deleteRecursively()
                stagingRoot.deleteRecursively()
            }
        }
        val fresh = PersistedState(binaryFingerprint = fp)
        saveStateLocked(fresh)
        return fresh
    }

    private fun JSONObject.optNullableVersion(key: String): String? {
        if (isNull(key)) return null
        return optString(key, "")
            .trim()
            .takeIf { it.isNotEmpty() && !it.equals("null", ignoreCase = true) }
    }

    private fun saveStateLocked(state: PersistedState) {
        runCatching {
            val j = JSONObject()
                .put("binaryFingerprint", state.binaryFingerprint)
                .put("activeVersion", state.activeVersion ?: JSONObject.NULL)
                .put("pendingVersion", state.pendingVersion ?: JSONObject.NULL)
                .put("rolledBackVersion", state.rolledBackVersion ?: JSONObject.NULL)
                .put("bootFailCount", state.bootFailCount)
            val tmp = File(otaRoot, "state.json.tmp")
            tmp.writeText(j.toString(), StandardCharsets.UTF_8)
            if (!tmp.renameTo(stateFile)) {
                tmp.copyTo(stateFile, overwrite = true)
                tmp.delete()
            }
        }
    }

    private fun pruneUnusedBundlesLocked(keep: Set<String>) {
        bundlesRoot.listFiles()?.forEach { dir ->
            if (dir.name !in keep) {
                dir.deleteRecursively()
            }
        }
    }

    private fun hasValidEntryHtml(dir: File): Boolean {
        val idx = File(dir, "index.html")
        return idx.isFile && idx.length() > 32L
    }

    private fun builtInAssetPathFor(manifestPath: String): String =
        if (manifestPath.startsWith("bootstrap/")) manifestPath.removePrefix("bootstrap/")
        else "public/$manifestPath"

    private fun tryReuseLocalFile(
        f: ManifestFile,
        activeDir: File?,
        stageDir: File,
    ): Boolean {
        val target = File(stageDir, f.path)
        target.parentFile?.mkdirs()

        if (activeDir != null) {
            val candidate = File(activeDir, f.path)
            if (fileMatches(candidate, f.size, f.sha256)) {
                candidate.copyTo(target, overwrite = true)
                return true
            }
        }

        if (copyBuiltInAssetIfMatching(builtInAssetPathFor(f.path), f.size, f.sha256, target)) {
            return true
        }
        return false
    }

    private fun downloadFile(
        f: ManifestFile,
        baseStr: String,
        stageDir: File,
        onChunk: (Int) -> Unit,
    ) {
        val target = File(stageDir, f.path)
        target.parentFile?.mkdirs()

        val encodedPath = f.path.split('/').joinToString("/") { Uri.encode(it) }
        val url = "$baseStr/files/$encodedPath?v=${f.sha256.take(12)}"
        val conn = URL(url).openConnection() as HttpURLConnection
        val tmp = File(target.parentFile, "${target.name}.part")
        val digest = MessageDigest.getInstance("SHA-256")
        var totalWritten = 0L

        try {
            conn.connectTimeout = 15_000
            conn.readTimeout = 30_000
            if (conn.responseCode !in 200..299) {
                throw IllegalStateException("HTTP ${conn.responseCode} for ${f.path}")
            }
            conn.inputStream.use { input ->
                tmp.outputStream().use { out ->
                    val buf = ByteArray(32 * 1024)
                    while (true) {
                        val read = input.read(buf)
                        if (read <= 0) break
                        out.write(buf, 0, read)
                        digest.update(buf, 0, read)
                        totalWritten += read
                        onChunk(read)
                    }
                }
            }
        } finally {
            conn.disconnect()
        }

        val actualSha256 = digest.digest().joinToString("") { "%02x".format(it) }
        if (totalWritten != f.size || actualSha256 != f.sha256) {
            tmp.delete()
            throw IllegalStateException("integrity mismatch for ${f.path}")
        }
        if (!tmp.renameTo(target)) {
            tmp.copyTo(target, overwrite = true)
            tmp.delete()
        }
    }

    private fun fileMatches(file: File, expectedSize: Long, expectedSha256: String): Boolean {
        if (!file.isFile || file.length() != expectedSize) return false
        return runCatching { sha256Hex(file.readBytes()) == expectedSha256 }.getOrDefault(false)
    }

    private fun copyBuiltInAssetIfMatching(
        assetPath: String,
        expectedSize: Long,
        expectedSha256: String,
        dest: File,
    ): Boolean = runCatching {
        val bytes = appContext.assets.open(assetPath).use { it.readBytes() }
        if (bytes.size.toLong() != expectedSize || sha256Hex(bytes) != expectedSha256) {
            return false
        }
        dest.writeBytes(bytes)
        true
    }.getOrDefault(false)

    private fun copyAssetIfPresent(assetPath: String, dest: File) {
        runCatching {
            appContext.assets.open(assetPath).use { input ->
                dest.outputStream().use { out -> input.copyTo(out) }
            }
        }
    }

    private fun builtInAssetsMatchAll(files: List<ManifestFile>): Boolean {
        val idx = files.firstOrNull { it.path == "index.html" } ?: return false
        if (!builtInAssetMatches(idx)) return false
        return files.all { builtInAssetMatches(it) }
    }

    private fun builtInAssetMatches(f: ManifestFile): Boolean = runCatching {
        val bytes = appContext.assets.open(builtInAssetPathFor(f.path)).use { it.readBytes() }
        bytes.size.toLong() == f.size && sha256Hex(bytes) == f.sha256
    }.getOrDefault(false)

    private fun parseManifest(j: JSONObject): RemoteManifest? = runCatching {
        val arr = j.getJSONArray("files")
        val list = ArrayList<ManifestFile>(arr.length())
        for (i in 0 until arr.length()) {
            val item = arr.getJSONObject(i)
            list.add(
                ManifestFile(
                    path = item.getString("path"),
                    size = item.getLong("size"),
                    sha256 = item.getString("sha256"),
                ),
            )
        }
        RemoteManifest(
            bundleVersion = j.getString("bundleVersion"),
            minNativeVersion = j.optNullableVersion("minNativeVersion") ?: "0.1.0",
            signature = j.getString("signature"),
            files = list,
        )
    }.getOrNull()

    companion object {
        private const val TAG = "VelaMobileOta"
        private const val MAX_BOOT_FAILURES = 2
        private const val WATCHDOG_MS = 12_000L
        internal const val DEFAULT_PUBLIC_KEY_SPKI_B64 =
            "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEVPQiwf3PV6J+MPPKx4EevxLXW42yqNjQvR2Gl8ks5CvqNU/QNgfsFcKwpMR7zbwbMqUPMdvLnJslpK5vQp+osg=="
        private val TRUSTED_ORIGINS = listOf("https://dl.velaterm.com/", "https://dl.velaterm.cn/")
        private val SAFE_VERSION_REGEX = Regex("^[A-Za-z0-9._+-]{1,64}$")

        @Volatile
        private var instance: OtaBundleManager? = null

        @JvmStatic
        fun getInstance(context: Context): OtaBundleManager {
            return instance ?: synchronized(this) {
                instance ?: OtaBundleManager(context).also { instance = it }
            }
        }

        internal fun isTrustedBaseUrl(raw: String): Boolean {
            val normalized = if (raw.endsWith("/")) raw else "$raw/"
            return TRUSTED_ORIGINS.any { normalized.startsWith(it) }
        }

        internal fun sha256Hex(bytes: ByteArray): String =
            MessageDigest.getInstance("SHA-256")
                .digest(bytes)
                .joinToString("") { "%02x".format(it) }

        private fun decodeBase64(raw: String): ByteArray =
            try {
                Base64.decode(raw, Base64.DEFAULT)
            } catch (_: Throwable) {
                java.util.Base64.getMimeDecoder().decode(raw)
            }

        internal fun verifySignature(manifest: RemoteManifest, publicKeySpkiB64: String): Boolean = runCatching {
            val pubBytes = decodeBase64(publicKeySpkiB64.trim())
            val sigBytes = decodeBase64(manifest.signature.trim())
            val pubKey = KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(pubBytes))
            val sorted = manifest.files.sortedWith { a, b -> a.path.compareTo(b.path) }
            val sb = StringBuilder()
            sb.append("vlx-mobile-ota-v1\n")
            sb.append("bundleVersion=").append(manifest.bundleVersion).append('\n')
            sb.append("minNativeVersion=").append(manifest.minNativeVersion).append('\n')
            sb.append("files=").append(sorted.size)
            for (f in sorted) {
                sb.append('\n')
                    .append(f.path)
                    .append('\t')
                    .append(f.size)
                    .append('\t')
                    .append(f.sha256)
            }
            val verifier = Signature.getInstance("SHA256withECDSA")
            verifier.initVerify(pubKey)
            verifier.update(sb.toString().toByteArray(StandardCharsets.UTF_8))
            verifier.verify(sigBytes)
        }.getOrDefault(false)

        internal fun isSafeVersion(v: String): Boolean = SAFE_VERSION_REGEX.matches(v)

        internal fun isSafeRelativePath(raw: String): Boolean {
            if (raw.isEmpty() || raw.startsWith('/') || raw.contains('\\') || raw.contains('\u0000')) {
                return false
            }
            val parts = raw.split('/')
            return parts.none { it.isEmpty() || it == "." || it == ".." || it.startsWith('.') }
        }

        internal fun compareVersions(lhs: String, rhs: String): Int {
            val a = parseVersionParts(lhs)
            val b = parseVersionParts(rhs)
            val len = maxOf(a.size, b.size)
            for (i in 0 until len) {
                val av = a.getOrElse(i) { 0 }
                val bv = b.getOrElse(i) { 0 }
                if (av != bv) return if (av > bv) 1 else -1
            }
            return 0
        }

        internal fun isVersionCompatible(nativeVer: String, minRequired: String): Boolean =
            compareVersions(nativeVer, minRequired) >= 0

        internal fun normalizeThreePartVersion(raw: String): String {
            val parts = parseVersionParts(raw)
            val major = parts.getOrElse(0) { 0 }
            val minor = parts.getOrElse(1) { 1 }
            val patch = parts.getOrElse(2) { 0 }
            return "$major.$minor.$patch"
        }

        private fun parseVersionParts(raw: String): List<Int> =
            raw.substringBefore('-').split('.').map { it.toIntOrNull() ?: 0 }
    }
}
