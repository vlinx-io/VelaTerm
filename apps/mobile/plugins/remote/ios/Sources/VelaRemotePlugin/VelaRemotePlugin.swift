import Foundation
import Capacitor
import UIKit
import SafariServices
import AVFoundation
import UniformTypeIdentifiers
import WebKit
import Security
import Crypto
import Citadel
import NIO
import NIOSSH

private struct RemoteFailure: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

private struct AccountFailure: LocalizedError {
    let code: String
    let message: String
    var errorDescription: String? { message }
}

final class Vault {
    private let lock = NSRecursiveLock()
    private let account: String
    init(account: String = "vault") { self.account = account }
    func update<T>(_ change: (inout [String: Any]) throws -> T) throws -> T {
        lock.lock(); defer { lock.unlock() }
        var store = try read()
        let result = try change(&store)
        try write(store)
        return result
    }
    func read() throws -> [String: Any] {
        lock.lock(); defer { lock.unlock() }
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "com.velaterm.mobile.remote", kSecAttrAccount as String: account, kSecReturnData as String: true]
        var value: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &value)
        if status == errSecItemNotFound { return ["connections": [[String: Any]](), "keys": [String: String]()] }
        guard status == errSecSuccess, let data = value as? Data, let object = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw RemoteFailure(MobileText.get("mobile.native.keychainReadFailed", ["code": String(status)])) }
        return object
    }
    func write(_ object: [String: Any]) throws {
        lock.lock(); defer { lock.unlock() }
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "com.velaterm.mobile.remote", kSecAttrAccount as String: account]
        let value: [String: Any] = [kSecValueData as String: try JSONSerialization.data(withJSONObject: object), kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        var status = SecItemUpdate(query as CFDictionary, value as CFDictionary)
        if status == errSecItemNotFound { status = SecItemAdd(query.merging(value) { _, new in new } as CFDictionary, nil) }
        guard status == errSecSuccess else { throw RemoteFailure(MobileText.get("mobile.native.keychainWriteFailed", ["code": String(status)])) }
    }
}

private final class HostValidator: NIOSSHClientServerAuthenticationDelegate {
    let verify: (String) async throws -> Void
    init(_ verify: @escaping (String) async throws -> Void) { self.verify = verify }
    func validateHostKey(hostKey: NIOSSHPublicKey, validationCompletePromise: EventLoopPromise<Void>) {
        let representation = String(openSSHPublicKey: hostKey)
        guard let encoded = representation.split(separator: " ").dropFirst().first, let data = Data(base64Encoded: String(encoded)) else { validationCompletePromise.fail(RemoteFailure(MobileText.get("mobile.native.hostKeyUnreadable"))); return }
        let fingerprint = "SHA256:" + Data(SHA256.hash(data: data)).base64EncodedString().replacingOccurrences(of: "=", with: "")
        Task { do { try await verify(fingerprint); validationCompletePromise.succeed(()) } catch { validationCompletePromise.fail(error) } }
    }
}

/// Each accepted TCP connection gets one SSH direct-tcpip channel. Reads are
/// paced by the peer's write completion so terminal output cannot grow without bound.
private final class Relay: ChannelInboundHandler {
    typealias InboundIn = ByteBuffer
    let peer: Channel
    init(peer: Channel) { self.peer = peer }
    func channelActive(context: ChannelHandlerContext) { context.read(); context.fireChannelActive() }
    func handlerAdded(context: ChannelHandlerContext) { if context.channel.isActive { context.read() } }
    func channelRead(context: ChannelHandlerContext, data: NIOAny) {
        let current = context.channel
        peer.writeAndFlush(unwrapInboundIn(data)).whenComplete { result in
            switch result { case .success: current.read(); case .failure: current.close(promise: nil) }
        }
    }
    func channelInactive(context: ChannelHandlerContext) { peer.close(promise: nil) }
    func errorCaught(context: ChannelHandlerContext, error: Error) { context.close(promise: nil); peer.close(promise: nil) }
}

@objc(VelaRemotePlugin)
public class VelaRemotePlugin: CAPPlugin, CAPBridgedPlugin, SFSafariViewControllerDelegate, UIDocumentPickerDelegate {
    public let identifier = "VelaRemotePlugin"
    public let jsName = "VelaRemote"
    public let pluginMethods: [CAPPluginMethod] = [
        "list", "save", "remove", "connect", "disconnect", "status",
        "scanURL", "account", "notifications", "region",
        "generateKey", "importKeyFile",
        "confirmOtaBoot", "getOtaStatus", "syncOtaBundle", "applyPendingOtaBundle",
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }
    let vault = Vault()
    private var client: SSHClient?
    private var listener: Channel?
    private var activeLocalPort: Int = 0
    private var children: [Channel] = []
    private let childrenLock = NSLock()
    private var task: Task<Void, Never>?
    private var resumeTask: Task<Void, Never>?
    private var generation = 0
    private var activeID: String?
    private var browser: ProjectBrowser?
    private var prompts: TrustPromptCoordinator!
    private var keyImportCall: CAPPluginCall?
    public override func load() {
        prompts = TrustPromptCoordinator { [weak self] request, finish in
            guard let self else { finish(false); return {} }
            return self.presentTrustAlert(request, finish: finish)
        }
        TaskNotifications.shared.activate()
        TaskNotifications.shared.shouldSuppressForeground = { [weak self] connectionID, sessionID in
            guard let self, let existing = self.browser else { return false }
            return existing.isViewingSession(connectionID: connectionID, sessionID: sessionID, activeID: self.activeID)
        }
        TaskNotifications.shared.onOpen = { [weak self] event in
            Task { @MainActor in await self?.handleNotificationOpen(event) }
        }
    }
    @MainActor private func handleNotificationOpen(_ event: [String: Any]) async {
        let id = event["id"] as? String ?? ""
        let session = event["sessionId"] as? String ?? ""
        guard !id.isEmpty, id.utf8.count <= 256, session.utf8.count <= 256 else { return }
        if let existing = browser, existing.matchesNotificationConnection(id, activeID: activeID) {
            existing.openSessionFromNotification(session)
            return
        }
        if let existing = browser {
            generation += 1; existing.invalidateTrust(); prompts.cancelInvalidRequests(); task?.cancel()
            activeID = nil; browser = nil
            let cleanup = detachTransport()
            existing.stopLoading()
            if let parent = existing.presentingViewController {
                await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
                    parent.dismiss(animated: false) { continuation.resume() }
                }
            } else if existing.presentedViewController != nil {
                await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
                    existing.dismiss(animated: false) { continuation.resume() }
                }
            }
            Task { await cleanup() }
        }
        notifyListeners("notificationOpen", data: event, retainUntilConsumed: true)
    }
    @objc func notifications(_ call: CAPPluginCall) {
        Task {
            do {
                switch call.getString("action") ?? "status" {
                case "enable": try await PushRegistration.shared.enable()
                case "disable": try await PushRegistration.shared.disable()
                case "test": try await PushRegistration.shared.test(call.getString("id") ?? "")
                case "status": break
                default: throw PushFailure("PUSH_DISABLED")
                }
                call.resolve(await PushRegistration.shared.status())
            } catch { let code = (error as? PushFailure)?.code ?? "PUSH_RELAY_UNAVAILABLE"; call.reject(code, code) }
        }
    }
    private func string(_ row: [String: Any], _ key: String) -> String { row[key] as? String ?? "" }
    private func number(_ row: [String: Any], _ key: String) -> Int { row[key] as? Int ?? 0 }
    private func port(_ row: [String: Any], _ key: String) throws -> Int {
        let value = number(row, key); guard (1...65535).contains(value) else { throw RemoteFailure(MobileText.get("mobile.native.portRange")) }; return value
    }
    private func safeURL(_ address: String) throws -> URL {
        guard let url = URL(string: address), ["https", "http"].contains(url.scheme ?? ""), let host = url.host, !host.isEmpty, url.user == nil, url.password == nil else { throw RemoteFailure(MobileText.get("mobile.native.addressInvalid")) }
        guard url.scheme != "http" || ["localhost", "127.0.0.1", "[::1]", "::1"].contains(host) else { throw RemoteFailure(MobileText.get("mobile.native.httpsRequired")) }
        return url
    }
    private func validate(_ row: [String: Any]) throws {
        guard !string(row, "name").trimmingCharacters(in: .whitespaces).isEmpty else { throw RemoteFailure(MobileText.get("mobile.native.nameRequired")) }
        if string(row, "mode") == "url" { _ = try safeURL(string(row, "url")); return }
        guard string(row, "mode") == "ssh", !string(row, "host").isEmpty, !string(row, "username").isEmpty, string(row, "host").rangeOfCharacter(from: CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn: "/@"))) == nil else { throw RemoteFailure(MobileText.get("mobile.native.sshHostInvalid")) }
        _ = try port(row, "port")
        guard ["password", "key"].contains(string(row, "auth")), !string(row, string(row, "auth") == "key" ? "privateKey" : "password").isEmpty else { throw RemoteFailure(MobileText.get("mobile.native.sshCredentialsRequired")) }
        if string(row, "service") == "manual" { _ = try port(row, "remotePort") }
        else if string(row, "service") != "auto" { throw RemoteFailure(MobileText.get("mobile.native.serviceModeRequired")) }
    }
    private func record(_ id: String) throws -> [String: Any] {
        guard let row = (try vault.read()["connections"] as? [[String: Any]])?.first(where: { string($0, "id") == id }) else { throw RemoteFailure(MobileText.get("mobile.native.connectionMissing")) }; return row
    }
    private let diagnosticLock = NSLock()
    private var diagnosticOperation = UUID().uuidString
    private var diagnosticPhaseAt = ProcessInfo.processInfo.systemUptime
    private var diagnosticPreviousPhase = "idle"
    private func state(_ phase: String) {
        diagnosticLock.lock()
        let now = ProcessInfo.processInfo.systemUptime
        if phase == "connecting" { diagnosticOperation = UUID().uuidString; diagnosticPhaseAt = now }
        let safePhase = ["connecting", "confirming", "preparing", "forwarding", "ready", "error", "disconnected"].contains(phase) ? phase : "unknown"
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd HH:mm:ss"
        let level = safePhase == "error" ? "WARN " : "INFO "
        // Never include connection records, URLs, credentials or exception messages.
        let line = "\(formatter.string(from: Date())) [\(level)] [system] event=mobile_connection operationId=\(diagnosticOperation) step=\(safePhase) previousStep=\(diagnosticPreviousPhase) durationMs=\(Int((now-diagnosticPhaseAt)*1000))"
        diagnosticPhaseAt = now
        diagnosticPreviousPhase = safePhase
        diagnosticLock.unlock()
        NSLog("%@", line)
        notifyListeners("state", data: ["phase": phase])
    }
    private var scanningURL = false
    @objc func scanURL(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard !self.scanningURL else { call.reject(MobileText.get("mobile.native.scanBusy"), "SCAN_BUSY"); return }
            self.scanningURL = true
            let presentScanner: (Bool) -> Void = { allowed in
                DispatchQueue.main.async {
                    guard allowed else { self.scanningURL = false; call.reject(MobileText.get("mobile.native.cameraPermissionDenied"), "CAMERA_PERMISSION_DENIED"); return }
                    guard let presenter = self.bridge?.viewController, presenter.presentedViewController == nil else {
                        self.scanningURL = false; call.reject(MobileText.get("mobile.native.scanUnavailable"), "SCAN_UNAVAILABLE"); return
                    }
                    let scanner = URLScanner()
                    scanner.modalPresentationStyle = .fullScreen
                    scanner.completion = { value, error in
                        self.scanningURL = false
                        if let error { call.reject(error, "SCAN_UNAVAILABLE"); return }
                        guard let value else { call.resolve(["cancelled": true]); return }
                        do {
                            guard value.utf8.count <= 8192 else { throw RemoteFailure(MobileText.get("mobile.native.qrTooLong")) }
                            let url = try self.safeURL(value.trimmingCharacters(in: .whitespacesAndNewlines))
                            call.resolve(["url": url.absoluteString, "name": url.host ?? MobileText.get("mobile.native.urlConnectionName")])
                        } catch { call.reject(error.localizedDescription, "INVALID_QR_URL") }
                    }
                    presenter.present(scanner, animated: true)
                }
            }
            switch AVCaptureDevice.authorizationStatus(for: .video) {
            case .authorized: presentScanner(true)
            case .notDetermined: AVCaptureDevice.requestAccess(for: .video, completionHandler: presentScanner)
            default: presentScanner(false)
            }
        }
    }
    @MainActor private var accountAttempt: [String: String]?
    @MainActor private weak var accountBrowser: SFSafariViewController?
    @MainActor private var accountBrowserClosed = false
    @MainActor private var accountPollingTask: Task<Void, Never>?
    @MainActor private var accountPollingCode: String?
    @MainActor private var accountLoginFailure: AccountFailure?
    @MainActor private var accountApprovedCode: String?
    private func normalizeAuthCode(_ raw: String) -> String? {
        // 30 unambiguous uppercase alphanumeric characters (excludes 0, 1, I, L, O, U).
        let alphabet = "23456789ABCDEFGHJKMNPQRSTVWXYZ"
        var cleaned = ""
        cleaned.reserveCapacity(12)
        for ch in raw {
            if ch.isWhitespace || ch == "-" { continue }
            let upper = String(ch).uppercased()
            guard upper.count == 1, let scalar = upper.first, alphabet.contains(scalar), cleaned.count < 12 else { return nil }
            cleaned.append(scalar)
        }
        return cleaned.count == 12 ? cleaned : nil
    }
    private func currentRegion() -> String {
        if let saved = (try? vault.read())?["region"] as? String, saved == "cn" || saved == "global" {
            return saved
        }
        let lang = (Locale.preferredLanguages.first ?? "").lowercased()
        let tz = TimeZone.current.identifier
        let isCn = tz == "Asia/Shanghai" || tz == "Asia/Chongqing" || tz == "Asia/Harbin" || tz == "Asia/Urumqi"
            || (lang.hasPrefix("zh") && !lang.contains("hant") && !lang.contains("tw") && !lang.contains("hk"))
        return isCn ? "cn" : "global"
    }
    private func regionHost() -> String { currentRegion() == "cn" ? "velaterm.cn" : "velaterm.com" }
    private func regionOrigin() -> String { "https://" + regionHost() }
    private func otaBaseUrls() -> [String] {
        currentRegion() == "cn"
            ? ["https://dl.velaterm.cn/mobile-ota/v1", "https://dl.velaterm.com/mobile-ota/v1"]
            : ["https://dl.velaterm.com/mobile-ota/v1", "https://dl.velaterm.cn/mobile-ota/v1"]
    }
    @objc func region(_ call: CAPPluginCall) {
        let action = call.getString("action") ?? "get"
        do {
            if action == "set" {
                let value = (call.getString("region") ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                guard value == "cn" || value == "global" else {
                    call.reject(MobileText.get("mobile.native.accountActionInvalid"), "INVALID_REGION")
                    return
                }
                try vault.update { $0["region"] = value }
            }
            let current = currentRegion()
            call.resolve(["region": current, "origin": regionOrigin()])
        } catch {
            call.reject(error.localizedDescription, "STORAGE_ERROR")
        }
    }
    private static func sshString(_ data: Data) -> Data {
        var len = UInt32(data.count).bigEndian
        var out = Data(bytes: &len, count: 4)
        out.append(data)
        return out
    }
    private static func generateOpenSSHEd25519Keypair() -> (privateKey: String, publicKey: String) {
        let key = Curve25519.Signing.PrivateKey()
        let pubRaw = key.publicKey.rawRepresentation
        let privRaw = key.rawRepresentation
        let keyType = Data("ssh-ed25519".utf8)
        let pubBlob = sshString(keyType) + sshString(pubRaw)
        let publicKey = "ssh-ed25519 \(pubBlob.base64EncodedString()) velaterm-mobile"

        var checkInt = UInt32.random(in: 0...UInt32.max).bigEndian
        let checkData = Data(bytes: &checkInt, count: 4)
        var privBlock = Data()
        privBlock.append(checkData)
        privBlock.append(checkData)
        privBlock.append(sshString(keyType))
        privBlock.append(sshString(pubRaw))
        privBlock.append(sshString(privRaw + pubRaw))
        privBlock.append(sshString(Data("velaterm-mobile".utf8)))
        var pad: UInt8 = 1
        while privBlock.count % 8 != 0 {
            privBlock.append(pad)
            pad &+= 1
        }

        var full = Data("openssh-key-v1\0".utf8)
        full.append(sshString(Data("none".utf8)))
        full.append(sshString(Data("none".utf8)))
        full.append(sshString(Data()))
        var count = UInt32(1).bigEndian
        full.append(Data(bytes: &count, count: 4))
        full.append(sshString(pubBlob))
        full.append(sshString(privBlock))

        let b64 = full.base64EncodedString()
        var lines: [String] = ["-----BEGIN OPENSSH PRIVATE KEY-----"]
        var idx = b64.startIndex
        while idx < b64.endIndex {
            let next = b64.index(idx, offsetBy: 70, limitedBy: b64.endIndex) ?? b64.endIndex
            lines.append(String(b64[idx..<next]))
            idx = next
        }
        lines.append("-----END OPENSSH PRIVATE KEY-----")
        return (lines.joined(separator: "\n") + "\n", publicKey)
    }
    @objc func generateKey(_ call: CAPPluginCall) {
        let pair = Self.generateOpenSSHEd25519Keypair()
        call.resolve(["privateKey": pair.privateKey, "publicKey": pair.publicKey])
    }
    @objc func importKeyFile(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.keyImportCall == nil, let presenter = self.bridge?.viewController, presenter.presentedViewController == nil else {
                call.reject(MobileText.get("mobile.native.scanUnavailable"), "IMPORT_BUSY")
                return
            }
            self.keyImportCall = call
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.data, .text, .item], asCopy: true)
            picker.allowsMultipleSelection = false
            picker.delegate = self
            presenter.present(picker, animated: true)
        }
    }
    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        let call = keyImportCall; keyImportCall = nil
        call?.resolve(["cancelled": true])
    }
    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        let call = keyImportCall; keyImportCall = nil
        guard let url = urls.first else { call?.resolve(["cancelled": true]); return }
        do {
            let data = try Data(contentsOf: url)
            guard data.count <= 65536, let text = String(data: data, encoding: .utf8), !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                call?.reject(MobileText.get("mobile.native.privateKeyUnreadable"), "INVALID_KEY")
                return
            }
            call?.resolve(["privateKey": text])
        } catch {
            call?.reject(MobileText.get("mobile.native.privateKeyUnreadable"), "INVALID_KEY")
        }
    }
    @objc func confirmOtaBoot(_ call: CAPPluginCall) {
        OtaBundleManager.shared.confirmBoot()
        call.resolve()
    }
    @objc func getOtaStatus(_ call: CAPPluginCall) {
        call.resolve(OtaBundleManager.shared.statusPayload())
    }
    @objc func syncOtaBundle(_ call: CAPPluginCall) {
        let customUrl = call.getString("baseUrl")?.trimmingCharacters(in: .whitespacesAndNewlines)
        let urls = (customUrl != nil && !customUrl!.isEmpty) ? [customUrl!] : otaBaseUrls()
        Task {
            let result = await OtaBundleManager.shared.syncBundle(baseUrls: urls) { [weak self] progress in
                self?.notifyListeners("otaProgress", data: progress)
            }
            call.resolve(result)
        }
    }
    @MainActor @objc func applyPendingOtaBundle(_ call: CAPPluginCall) {
        call.resolve(OtaBundleManager.shared.applyPendingBundleOnMain())
    }
    private func accountRequest(_ path: String, token: String? = nil, body: [String: Any]? = nil) async throws -> Any {
        var request = URLRequest(url: URL(string: regionOrigin() + path)!)
        request.timeoutInterval = 40
        if let token { request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
        if let body {
            request.httpMethod = "POST"; request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw RemoteFailure(MobileText.get("mobile.native.accountServiceUnavailable")) }
        if path == "/api/device-link/redeem-code" {
            if response.statusCode == 429 {
                throw AccountFailure(code: "ACCOUNT_AUTH_CODE_RATE_LIMITED", message: MobileText.get("mobile.native.authCodeRateLimited"))
            }
            if response.statusCode == 400 {
                let errCode = (try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any])?["code"] as? String
                if errCode == "invalid_or_expired_code" {
                    throw AccountFailure(code: "ACCOUNT_AUTH_CODE_INVALID", message: MobileText.get("mobile.native.authCodeInvalid"))
                }
                if errCode == "invalid_request" {
                    throw AccountFailure(code: "ACCOUNT_AUTH_CODE_INVALID_REQUEST", message: MobileText.get("mobile.native.authCodeInvalidRequest"))
                }
            }
        }
        if path.hasSuffix("/poll") && [401, 404].contains(response.statusCode) {
            throw AccountFailure(code: "ACCOUNT_LOGIN_EXPIRED", message: MobileText.get("mobile.native.loginRequestExpired"))
        }
        if response.statusCode == 401 { throw AccountFailure(code: "ACCOUNT_AUTH_REQUIRED", message: MobileText.get("mobile.native.sessionExpired")) }
        guard (200..<300).contains(response.statusCode) else { throw RemoteFailure(MobileText.get("mobile.native.accountServiceUnavailable")) }
        if data.isEmpty { return NSNull() }
        return try JSONSerialization.jsonObject(with: data, options: .fragmentsAllowed)
    }
    @MainActor private func accountPage(_ address: String) throws {
        guard let url = URL(string: address), url.scheme == "https",
            let host = url.host, host == "velaterm.com" || host == "velaterm.cn",
            url.user == nil, url.port == nil,
            let presenter = bridge?.viewController, presenter.presentedViewController == nil else { throw RemoteFailure(MobileText.get("mobile.native.accountWindowBusy")) }
        let view = SFSafariViewController(url: url); view.modalPresentationStyle = .fullScreen; view.delegate = self
        accountBrowser = view; presenter.present(view, animated: true)
    }
    @MainActor public func safariViewControllerDidFinish(_ controller: SFSafariViewController) {
        if controller === accountBrowser { accountBrowserClosed = true }
    }
    @MainActor private func failAccountLogin(_ error: AccountFailure) throws {
        try vault.update { $0.removeValue(forKey: "accountAttempt") }
        accountAttempt = nil
        accountLoginFailure = error
    }
    @MainActor func cancelAccountLogin() {
        accountPollingTask?.cancel(); accountPollingTask = nil; accountPollingCode = nil
        accountAttempt = nil; accountLoginFailure = nil; accountApprovedCode = nil
    }
    @MainActor private func pollAccountLogin() async throws -> Bool {
        guard let attempt = accountAttempt else {
            if let error = accountLoginFailure { throw error }
            // Native polling can finish while the WebView is suspended behind Safari.
            if let token = try vault.read()["accountToken"] as? String,
                let status = try await accountRequest("/api/device-link/host/status", token: token) as? [String: Any],
                status["linked"] as? Bool == true { return true }
            throw AccountFailure(code: "ACCOUNT_LOGIN_EXPIRED", message: MobileText.get("mobile.native.loginRestart"))
        }
        guard let code = attempt["code"], let poll = attempt["pollToken"], code.range(of: "^[A-Za-z0-9_-]{43}$", options: .regularExpression) != nil else {
            throw AccountFailure(code: "ACCOUNT_LOGIN_EXPIRED", message: MobileText.get("mobile.native.loginRestart"))
        }
        do {
            var result = try await accountRequest("/api/device-link/\(code)/poll", token: poll, body: [:])
            guard accountAttempt?["code"] == code else { return accountApprovedCode == code }
            if result is NSNull && accountBrowserClosed {
                // A close must not discard approval that raced with the first response.
                result = try await accountRequest("/api/device-link/\(code)/poll", token: poll, body: [:])
                guard accountAttempt?["code"] == code else { return accountApprovedCode == code }
            }
            if let value = result as? [String: Any], let credential = value["token"] as? String {
                try vault.update { $0["accountToken"] = credential; $0.removeValue(forKey: "accountAttempt") }
                accountAttempt = nil
                accountApprovedCode = code
                accountLoginFailure = nil
                accountBrowserClosed = false
                accountBrowser?.dismiss(animated: true)
                return true
            }
            if accountBrowserClosed {
                let error = AccountFailure(code: "ACCOUNT_LOGIN_CANCELLED", message: MobileText.get("mobile.native.loginRestart"))
                try failAccountLogin(error)
                throw error
            }
            return false
        } catch {
            // Responses from a replaced attempt must not alter the current login.
            if (error as? AccountFailure)?.code != "ACCOUNT_LOGIN_CANCELLED", accountAttempt?["code"] != code { return accountApprovedCode == code }
            throw error
        }
    }
    @MainActor private func maintainAccountLogin() {
        guard bridge != nil, let code = accountAttempt?["code"], accountPollingCode != code else { return }
        accountPollingTask?.cancel()
        accountPollingCode = code
        accountPollingTask = Task { [weak self] in
            defer {
                if self?.accountPollingCode == code { self?.accountPollingTask = nil; self?.accountPollingCode = nil }
            }
            // Full-screen Safari removes the underlying WebView, suspending its timers.
            while !Task.isCancelled {
                guard let self, self.accountAttempt?["code"] == code else { return }
                do { if try await self.pollAccountLogin() { return } }
                catch let error as AccountFailure {
                    guard self.accountAttempt?["code"] == code else { return }
                    do { try self.failAccountLogin(error); return } catch { }
                } catch { }
                do { try await Task.sleep(for: .seconds(2)) } catch { return }
            }
        }
    }
    @objc func account(_ call: CAPPluginCall) {
        let action = call.getString("action") ?? "status"
        Task { @MainActor in
            do {
                let saved = try vault.read()
                let token = saved["accountToken"] as? String
                if accountAttempt == nil { accountAttempt = saved["accountAttempt"] as? [String:String] }
                if accountAttempt != nil { maintainAccountLogin() }
                switch action {
                case "login":
                    cancelAccountLogin()
                    try vault.update { $0.removeValue(forKey: "accountAttempt") }
                    let key = Curve25519.KeyAgreement.PrivateKey()
                    let name = await MainActor.run { UIDevice.current.name }
                    guard let attempt = try await accountRequest("/api/device-link", body:["name":name,"publicKey":key.publicKey.rawRepresentation.base64EncodedString()]) as? [String:String],
                        let url = attempt["url"], attempt["code"] != nil, attempt["pollToken"] != nil else {throw RemoteFailure(MobileText.get("mobile.native.loginResponseInvalid"))}
                    accountAttempt = attempt
                    await MainActor.run { accountBrowserClosed = false }
                    try vault.update { $0["accountAttempt"] = attempt }
                    do { try await MainActor.run {try accountPage(url)} }
                    catch { accountAttempt = nil; try vault.update { $0.removeValue(forKey:"accountAttempt") }; throw error }
                    maintainAccountLogin()
                    call.resolve(["linked":false])
                case "poll":
                    call.resolve(["linked": try await pollAccountLogin()])
                case "redeemCode":
                    guard let normalized = normalizeAuthCode(call.getString("code") ?? "") else {
                        throw AccountFailure(code: "ACCOUNT_AUTH_CODE_INVALID", message: MobileText.get("mobile.native.authCodeInvalid"))
                    }
                    let key = Curve25519.KeyAgreement.PrivateKey()
                    let rawName = await MainActor.run { UIDevice.current.name }.trimmingCharacters(in: .whitespacesAndNewlines)
                    let deviceName = String((rawName.isEmpty ? "iPhone" : rawName).prefix(120))
                    let payload: [String: Any] = [
                        "code": normalized,
                        "name": deviceName,
                        "publicKey": key.publicKey.rawRepresentation.base64EncodedString(),
                    ]
                    guard let value = try await accountRequest("/api/device-link/redeem-code", body: payload) as? [String: Any],
                          let credential = value["token"] as? String, !credential.isEmpty else {
                        throw RemoteFailure(MobileText.get("mobile.native.accountServiceUnavailable"))
                    }
                    cancelAccountLogin()
                    await MainActor.run { accountBrowserClosed = false }
                    try vault.update { $0["accountToken"] = credential; $0.removeValue(forKey: "accountAttempt") }
                    call.resolve(["linked": true])
                case "status":
                    guard let token else {call.resolve(["linked":false,"pending":accountAttempt != nil]);return}
                    let value = try await accountRequest("/api/device-link/host/status",token:token)
                    var status = value as? [String:Any] ?? ["linked":false]
                    status["pending"] = accountAttempt != nil
                    call.resolve(status)
                case "devices":
                    guard let token else {throw RemoteFailure(MobileText.get("mobile.native.signInFirst"))}
                    call.resolve(["devices":try await accountRequest("/api/device-link/host/remote",token:token)])
                case "logout":
                    let accountStoreId = ProjectBrowser.storeIdentifier(for: "account")
                    if let token {
                        let push = await PushRegistration.shared.status()
                        for id in push["connections"] as? [String] ?? [] where id.hasPrefix("account_") { try await PushRegistration.shared.revoke(id) }
                        if let status = try await accountRequest("/api/device-link/host/status",token:token) as? [String:Any], status["linked"] as? Bool == true {
                            _ = try await accountRequest("/api/device-link/host/logout",token:token,body:[:])
                        }
                        try vault.update {$0.removeValue(forKey:"accountToken"); $0.removeValue(forKey:"accountAttempt")}
                    }
                    try? await WKWebsiteDataStore.remove(forIdentifier: accountStoreId)
                    cancelAccountLogin()
                    await MainActor.run { accountBrowserClosed = false }
                    call.resolve()
                case "open":
                    guard let token else {throw RemoteFailure(MobileText.get("mobile.native.signInFirst"))}
                    var body:[String:Any] = [:]
                    if let id = call.getString("deviceId") {guard UUID(uuidString:id) != nil else {throw RemoteFailure(MobileText.get("mobile.native.deviceInvalid"))};body["deviceId"] = id}
                    if let id = call.getString("grantId") {guard UUID(uuidString:id) != nil else {throw RemoteFailure(MobileText.get("mobile.native.grantInvalid"))};body["grantId"] = id}
                    guard let value = try await accountRequest("/api/device-link/host/browser-ticket",token:token,body:body) as? [String:String], let url = value["url"] else {throw RemoteFailure(MobileText.get("mobile.native.connectResponseInvalid"))}
                    if body["deviceId"] != nil || body["grantId"] != nil {
                        try await MainActor.run {
                            if let grantId = body["grantId"] as? String,
                               let existing = browser,
                               existing.matchesNotificationConnection("account_" + grantId.lowercased(), activeID: activeID) {
                                existing.openSessionFromNotification(call.getString("sessionId") ?? "")
                                return
                            }
                            guard browser == nil, let address = URL(string: url), address.scheme == "https",
                                  let host = address.host, host == "velaterm.com" || host == "velaterm.cn" else { throw RemoteFailure(MobileText.get("mobile.native.remoteWindowFailed")) }
                            activeID = "account"
                            openBrowser(address, "", "VelaTerm", requestedSession: call.getString("sessionId"))
                        }
                    } else { try await MainActor.run {try accountPage(url)} }
                    call.resolve()
                default: throw RemoteFailure(MobileText.get("mobile.native.accountActionInvalid"))
                }
            } catch let error as AccountFailure {
                if error.code == "ACCOUNT_LOGIN_EXPIRED" {
                    do { try failAccountLogin(error) }
                    catch { call.reject(error.localizedDescription,"ACCOUNT_ERROR"); return }
                }
                call.reject(error.localizedDescription,error.code)
            } catch {call.reject(error.localizedDescription,"ACCOUNT_ERROR")}
        }
    }
    @objc func list(_ call: CAPPluginCall) {
        do {
            let rows = try vault.update { store in
                let rows = ConnectionRecords.unique(store["connections"] as? [[String: Any]] ?? [])
                store["connections"] = rows
                return rows
            }
            call.resolve(["connections": rows.map(ConnectionRecords.summary)])
        } catch { call.reject(error.localizedDescription, "STORAGE_ERROR") }
    }
    @objc func save(_ call: CAPPluginCall) {
        Task {
            do {
                guard let input = call.getObject("connection") else { throw RemoteFailure(MobileText.get("mobile.native.connectionConfigMissing")) }
                if let id = input["id"] as? String, call.getString("copyFromId") == nil {
                    let rows = try vault.read()["connections"] as? [[String: Any]] ?? []
                    try validate(ConnectionRecords.prepared(input, in: rows))
                    try await PushRegistration.shared.revoke(id)
                }
                let row = try vault.update { store in
                    var rows = store["connections"] as? [[String: Any]] ?? []
                    let copyID = call.getString("copyFromId")
                    let prepared: [String: Any]
                    if let copyID {
                        guard input["id"] == nil, let source = rows.first(where: { string($0, "id") == copyID }), string(source, "mode") == string(input, "mode") else {
                            throw RemoteFailure(MobileText.get("mobile.native.sourceConnectionMissing"))
                        }
                        prepared = ConnectionRecords.copied(input, from: source)
                    } else { prepared = ConnectionRecords.prepared(input, in: rows) }
                    try validate(prepared)
                    let saved = ConnectionRecords.upsert(prepared, into: &rows, preserveEquivalent: copyID != nil)
                    store["connections"] = rows
                    return saved
                }
                call.resolve(["connection": ConnectionRecords.summary(row)])
            } catch { call.reject(error.localizedDescription, "INVALID_CONNECTION") }
        }
    }
    func saveWebPassword(_ password: String, for id: String) throws {
        try vault.update { store in
            var rows = store["connections"] as? [[String: Any]] ?? []
            guard let index = rows.firstIndex(where: { string($0, "id") == id }) else { throw RemoteFailure(MobileText.get("mobile.native.connectionMissing")) }
            var row = rows[index]; row["webPassword"] = password
            _ = ConnectionRecords.upsert(row, into: &rows)
            store["connections"] = rows
        }
    }
    @objc func remove(_ call: CAPPluginCall) {
        Task {
            do {
                let id = call.getString("id") ?? ""
                try await PushRegistration.shared.revoke(id)
                try vault.update { store in store["connections"] = (store["connections"] as? [[String: Any]] ?? []).filter { string($0,"id") != id } }
                if !id.isEmpty {
                    let storeId = ProjectBrowser.storeIdentifier(for: id)
                    await MainActor.run {
                        Task { try? await WKWebsiteDataStore.remove(forIdentifier: storeId) }
                    }
                }
                call.resolve()
            } catch { call.reject((error as? PushFailure)?.code ?? error.localizedDescription, "STORAGE_ERROR") }
        }
    }
    @MainActor private func approve(_ identity: String, _ fingerprint: String, _ changed: Bool,
                                    isCurrent: @escaping () -> Bool) async -> Bool {
        let accepted = await prompts.decide(.init(identity: identity, fingerprint: fingerprint, changed: changed), isCurrent: isCurrent)
        return accepted && !Task.isCancelled && isCurrent()
    }
    @MainActor private func settledPresenter() async throws -> UIViewController {
        for _ in 0..<50 {
            try Task.checkCancellation()
            var top = bridge?.viewController
            while let next = top?.presentedViewController { top = next }
            if let top, !(top is UIAlertController), !top.isBeingPresented, !top.isBeingDismissed, top.view.window != nil { return top }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        throw RemoteFailure("No view controller available for the fingerprint prompt")
    }
    @MainActor private func presentTrustAlert(_ request: TrustPromptCoordinator.Request,
                                              finish: @escaping @MainActor (Bool) -> Void) -> (() -> Void) {
        var alert: UIAlertController?
        let presentation = Task { @MainActor in
            do {
                let host = try await settledPresenter()
                try Task.checkCancellation()
                let identity = request.identity.hasPrefix("tls:")
                    ? MobileText.get("mobile.native.tlsIdentity", ["identity": request.identity]) : request.identity
                let view = UIAlertController(title: MobileText.get(request.changed ? "mobile.native.trustChangedTitle" : "mobile.native.trustTitle"), message: MobileText.get(request.changed ? "mobile.native.trustChangedBody" : "mobile.native.trustBody", ["identity": identity, "fingerprint": request.fingerprint]), preferredStyle: .alert)
                alert = view
                view.addAction(UIAlertAction(title: MobileText.get("common.cancel"), style: .cancel) { _ in finish(false) })
                let trust = UIAlertAction(title: MobileText.get("mobile.native.trustAccept"), style: .default) { _ in finish(true) }
                view.addAction(trust); view.preferredAction = trust
                host.present(view, animated: true)
                var shown = false, ticks = 0, gone = 0
                while !Task.isCancelled {
                    ticks += 1
                    if view.view.window != nil { shown = true; gone = 0 } else if shown { gone += 1 }
                    if (!shown && ticks >= 50) || gone >= 10 { finish(false); return }
                    try await Task.sleep(nanoseconds: 100_000_000)
                }
            } catch { finish(false) }
        }
        return { presentation.cancel(); alert?.dismiss(animated: false); alert = nil }
    }
    @MainActor private func verifyHost(_ identity: String, _ fingerprint: String, epoch: Int) async throws {
        guard generation == epoch else { throw RemoteFailure(MobileText.get("mobile.native.connectionCancelled")) }
        let previous = (try vault.read()["keys"] as? [String: String])?[identity]
        if previous == fingerprint { return }
        state("confirming")
        let current = { [weak self] in self?.generation == epoch }
        guard await approve(identity, fingerprint, previous != nil, isCurrent: current), current() else {
            throw RemoteFailure(MobileText.get("mobile.native.hostKeyRejected"))
        }
        try vault.update { updated in
            guard current() else { return }
            var keys = updated["keys"] as? [String: String] ?? [:]; keys[identity] = fingerprint; updated["keys"] = keys
        }
    }
    private func resource(_ name: String) throws -> String {
        if let otaURL = OtaBundleManager.shared.activeBootstrapFileURL(named: name),
           let content = try? String(contentsOf: otaURL, encoding: .utf8) {
            return content
        }
        guard let url = Bundle.module.url(forResource: name, withExtension: nil, subdirectory: "Bootstrap") else { throw RemoteFailure(MobileText.get("mobile.native.resourceMissing")) }
        return try String(contentsOf: url, encoding: .utf8)
    }
    private func exec(_ command: String, using client: SSHClient) async throws -> String {
        let output = try await client.executeCommand(command, maxResponseSize: 1024*1024)
        return String(buffer: output).trimmingCharacters(in: .whitespacesAndNewlines)
    }
    /// Feed a pure-ASCII PowerShell script over stdin (`-Command -`) so antivirus products such as
    /// Huorong do not intercept `-EncodedCommand` on Windows hosts.
    private func execPowerShellStdin(_ script: String, using client: SSHClient) async throws -> String {
        var collected = Data()
        try await client.withExec("powershell -NoProfile -NonInteractive -Command -") { inbound, outbound in
            try await outbound.write(ByteBuffer(string: script + "\n\n"))
            for try await chunk in inbound {
                switch chunk {
                case .stdout(var buffer):
                    if let bytes = buffer.readBytes(length: buffer.readableBytes) {
                        collected.append(contentsOf: bytes)
                        if collected.count > 1024 * 1024 {
                            throw RemoteFailure(MobileText.get("mobile.native.responseTooLarge"))
                        }
                    }
                case .stderr:
                    break
                }
            }
        }
        return (String(data: collected, encoding: .utf8) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    }
    // Detach all old resources before yielding so cleanup cannot close a newer connection.
    private func detachTransport() -> () async -> Void {
        let oldListener = listener; listener = nil; let oldClient = client; client = nil
        activeLocalPort = 0
        let oldChildren = takeChildren()
        return {
            try? await oldListener?.close().get()
            for channel in oldChildren { try? await channel.close().get() }
            try? await oldClient?.close()
        }
    }
    func closeTransport() async { await detachTransport()() }
    private func takeChildren() -> [Channel] { childrenLock.lock(); defer { childrenLock.unlock() }; let result = children; children=[]; return result }
    private func addChild(_ channel: Channel) {
        childrenLock.lock(); children.append(channel); childrenLock.unlock()
        channel.closeFuture.whenComplete { [weak self, weak channel] _ in
            guard let self, let channel else { return }
            self.childrenLock.lock(); self.children.removeAll { $0 === channel }; self.childrenLock.unlock()
        }
    }
    @MainActor func establish(_ row: [String: Any], _ epoch: Int) async throws -> (URL, String) {
        if string(row,"mode") == "url" { return (try safeURL(string(row,"url")), string(row,"webPassword")) }
        state("connecting")
        let host = string(row,"host"), sshPort = try port(row,"port"), username = string(row,"username")
        let identity = "\(host):\(sshPort)"
        let validator = HostValidator { fingerprint in
            try await self.verifyHost(identity, fingerprint, epoch: epoch)
        }
        let authentication: SSHAuthenticationMethod
        if string(row,"auth") == "key" {
            let text = string(row,"privateKey"), pass = string(row,"passphrase").data(using: .utf8)!
            if let key = try? Curve25519.Signing.PrivateKey(sshEd25519: text, decryptionKey: pass.isEmpty ? nil : pass) { authentication = .ed25519(username: username, privateKey: key) }
            else if (try? Insecure.RSA.PrivateKey(sshRsa: text, decryptionKey: pass.isEmpty ? nil : pass)) != nil { throw RemoteFailure(MobileText.get("mobile.native.rsaUnsupported")) }
            else { throw RemoteFailure(MobileText.get("mobile.native.privateKeyUnreadable")) }
        } else { authentication = .passwordBased(username: username, password: string(row,"password")) }
        let ssh = try await SSHClient.connect(host: host, port: sshPort, authenticationMethod: authentication, hostKeyValidator: .custom(validator), reconnect: .never, connectTimeout: .seconds(120))
        if generation != epoch { try? await ssh.close(); throw RemoteFailure(MobileText.get("mobile.native.connectionCancelled")) }; client = ssh
        func execute(_ command: String) async throws -> String {
            guard self.generation == epoch else { throw RemoteFailure(MobileText.get("mobile.native.connectionCancelled")) }
            return try await self.exec(command, using: ssh)
        }
        state("preparing")
        var servicePort = number(row,"remotePort"), password = string(row,"webPassword")
        if string(row,"service") == "auto" {
            let uname = (try? await execute("uname -s")) ?? ""
            let windows = !["Linux","Darwin","MINGW","CYGWIN"].contains(where: uname.contains)
            let discovery = try JSONSerialization.jsonObject(with: Data(resource("discover.json").utf8)) as! [String: String]
            let result: String
            if windows {
                result = (try? await self.execPowerShellStdin(discovery["windows"]!, using: ssh)) ?? ""
            } else {
                result = (try? await execute(discovery["posix"]!)) ?? ""
            }
            var record = (try? JSONSerialization.jsonObject(with: Data(result.utf8))) as? [String: Any] ?? [:]
            if record["port"] == nil || row["prepare"] as? Bool == true {
                let code = try resource("bootstrap-code.txt").trimmingCharacters(in: .whitespacesAndNewlines)
                let installArg = row["prepare"] as? Bool == true ? " --install" : ""
                let regionArg = " --region \(currentRegion())"
                let command = "\(windows ? "python" : "python3") -c \"\(code)\"\(installArg)\(regionArg)"
                let output = (try? await execute(command)) ?? ""
                guard let object = (try? JSONSerialization.jsonObject(with: Data(output.utf8))) as? [String: Any] else { throw RemoteFailure(MobileText.get("mobile.native.pythonRequired")) }
                record = object
                if let error = object["error"] as? String { throw RemoteFailure(error) }
            }
            servicePort = try port(record,"port"); password = string(record,"password")
        }
        guard generation == epoch else { throw RemoteFailure(MobileText.get("mobile.native.connectionCancelled")) }
        state("forwarding")
        let group = MultiThreadedEventLoopGroup.singleton
        let targetPort = servicePort
        let bootstrap = ServerBootstrap(group: group).serverChannelOption(ChannelOptions.socketOption(.so_reuseaddr), value: 1).childChannelOption(ChannelOptions.autoRead, value: false).childChannelInitializer { local in
            guard self.generation == epoch else { return local.close() }
            self.addChild(local)
            let promise = local.eventLoop.makePromise(of: Void.self)
            Task {
                do {
                    let peer = try await ssh.createDirectTCPIPChannel(using: SSHChannelType.DirectTCPIP(targetHost: "127.0.0.1", targetPort: targetPort, originatorAddress: local.remoteAddress!)) { remote in
                        remote.setOption(ChannelOptions.autoRead, value: false).flatMap { remote.pipeline.addHandler(Relay(peer: local)) }
                    }
                    guard self.generation == epoch else { try? await peer.close().get(); throw RemoteFailure(MobileText.get("mobile.native.connectionCancelled")) }
                    self.addChild(peer)
                    try await local.pipeline.addHandler(Relay(peer: peer)).get()
                    local.read(); peer.read(); promise.succeed(())
                } catch { promise.fail(error); local.close(promise: nil) }
            }
            return promise.futureResult
        }
        var preferred = number(row,"localPort")
        for _ in 0..<100 {
            let candidate = (10000...49151).contains(preferred) ? preferred : Int.random(in: 10000...49151)
            guard generation == epoch else { throw RemoteFailure(MobileText.get("mobile.native.connectionCancelled")) }
            do {
                let bound = try await bootstrap.bind(host:"127.0.0.1",port:candidate).get()
                guard generation == epoch else { try? await bound.close().get(); throw RemoteFailure(MobileText.get("mobile.native.connectionCancelled")) }
                listener = bound; break
            } catch { preferred = 0 }
        }
        guard let localPort = listener?.localAddress?.port else { throw RemoteFailure(MobileText.get("mobile.native.localPortFailed")) }
        activeLocalPort = localPort
        try vault.update { store in
            var rows = store["connections"] as? [[String: Any]] ?? []
            if let index = rows.firstIndex(where: { string($0,"id") == string(row,"id") }) { rows[index]["localPort"] = localPort }
            store["connections"] = rows
        }
        let url = URL(string:"http://127.0.0.1:\(localPort)")!
        var request = URLRequest(url: url.appendingPathComponent("api/mode")); request.timeoutInterval = 15
        let (_, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw RemoteFailure(MobileText.get("mobile.native.healthCheckFailed")) }
        return (url,password)
    }
    @MainActor @objc func connect(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { call.reject(MobileText.get("mobile.native.connectionIdMissing")); return }
        generation += 1; browser?.invalidateTrust(); prompts.cancelInvalidRequests(); let epoch = generation; task?.cancel(); resumeTask?.cancel(); activeID = id
        let cleanup = detachTransport()
        task = Task { @MainActor in
            await cleanup()
            do {
                guard generation == epoch else { throw RemoteFailure(MobileText.get("mobile.native.connectionCancelled")) }
                let row = try record(id); var (url,password) = try await establish(row,epoch)
                if let session = call.getString("sessionId"), !session.isEmpty, session.utf8.count <= 256 {
                    url = NotificationSessionRouting.withSession(url, session: session)
                }
                guard generation == epoch else { throw RemoteFailure(MobileText.get("mobile.native.connectionCancelled")) }
                self.openBrowser(url,password,string(row,"name")); state("ready"); call.resolve(["id":id])
            } catch { if generation == epoch { let cleanup = detachTransport(); state("error"); Task { await cleanup() } }; call.reject(error.localizedDescription,"REMOTE_ERROR") }
        }
    }
    @MainActor @objc func disconnect(_ call: CAPPluginCall) {
        generation += 1; browser?.invalidateTrust(); prompts.cancelInvalidRequests(); task?.cancel(); resumeTask?.cancel(); activeID = nil
        let cleanup = detachTransport()
        let current = browser; browser = nil
        current?.stopLoading()
        // Dismiss from the parent so an alert still finishing its transition cannot consume this dismissal.
        if let parent = current?.presentingViewController { parent.dismiss(animated: false) { call.resolve() } }
        else { current?.dismiss(animated: false); call.resolve() }
        state("disconnected")
        Task { await cleanup() }
    }
    @objc func status(_ call: CAPPluginCall) { call.resolve(["connected":client?.isConnected ?? (browser != nil),"id":activeID ?? ""]) }
    private func probeLocalHealth(port: Int) async -> Bool {
        guard port > 0, let url = URL(string: "http://127.0.0.1:\(port)/api/mode") else { return false }
        var request = URLRequest(url: url)
        request.timeoutInterval = 2
        request.cachePolicy = .reloadIgnoringLocalCacheData
        do {
            let (_, response) = try await URLSession.shared.data(for: request)
            return (response as? HTTPURLResponse)?.statusCode == 200
        } catch {
            return false
        }
    }
    @MainActor private func handleForegroundResume(for view: ProjectBrowser) {
        guard let id = activeID, browser === view else { return }
        if !view.isLiveForWarmResume { return }
        if id == "account" {
            view.notifyAppResumed(forceReconnect: false)
            return
        }
        guard let row = try? record(id) else { return }
        if string(row, "mode") == "url" {
            view.notifyAppResumed(forceReconnect: false)
            return
        }
        // SSH mode: probe tunnel first; if dead, rebuild silently in place on the same localPort without destroying WebView.
        let currentPort = activeLocalPort > 0 ? activeLocalPort : number(row, "localPort")
        let expectedGen = generation
        resumeTask?.cancel()
        resumeTask = Task { @MainActor [weak self, weak view] in
            guard let self, let view, self.browser === view, self.activeID == id, self.generation == expectedGen else { return }
            if await self.probeLocalHealth(port: currentPort) {
                if self.browser === view && self.generation == expectedGen {
                    view.notifyAppResumed(forceReconnect: false)
                }
                return
            }
            guard !Task.isCancelled, self.browser === view, self.activeID == id, self.generation == expectedGen else { return }
            // Rebuild SSH tunnel silently while keeping the WebView DOM and unsent drafts intact.
            self.generation += 1
            let epoch = self.generation
            let cleanup = self.detachTransport()
            await cleanup()
            do {
                guard self.generation == epoch, self.browser === view else { return }
                var latestRow = try self.record(id)
                if currentPort > 0 { latestRow["localPort"] = currentPort }
                let (nextURL, secret) = try await self.establish(latestRow, epoch)
                guard self.generation == epoch, self.browser === view else { return }
                if nextURL.port == currentPort || currentPort == 0 {
                    view.notifyAppResumed(forceReconnect: true)
                } else {
                    // Only reload if the OS forced a different localPort.
                    view.load(nextURL, password: secret, preserveCurrentPath: true)
                }
            } catch {
                // Keep WebView and unsent drafts intact; ConnectionBanner will surface offline state.
                if self.generation == epoch {
                    let cleanup = self.detachTransport()
                    Task { await cleanup() }
                    view.notifyAppResumed(forceReconnect: false)
                }
            }
        }
    }
    @MainActor private func openBrowser(_ url: URL, _ password: String, _ title: String, requestedSession: String? = nil) {
        if let existing = browser {
            existing.requestedSession = requestedSession
            existing.load(url, password: password, preserveCurrentPath: false)
            return
        }
        let view = ProjectBrowser(url:url,password:password,title:title)
        view.connectionID = activeID
        view.requestedSession = requestedSession
        let connectionID = activeID
        view.onSavePassword = { [weak self] value in
            guard let self, let id = connectionID, self.activeID == id, self.browser != nil else { throw RemoteFailure(MobileText.get("mobile.native.connectionClosed")) }
            try self.saveWebPassword(value, for: id)
        }
        view.onClose = { [weak self, weak view] in
            guard let self, self.browser === view else { return }
            self.generation += 1; self.browser?.invalidateTrust(); self.prompts.cancelInvalidRequests(); self.task?.cancel(); self.resumeTask?.cancel(); self.browser = nil; self.activeID = nil
            let cleanup = self.detachTransport()
            self.state("disconnected")
            Task { await cleanup() }
        }
        view.onForegroundResume = { [weak self, weak view] in
            guard let self, let view else { return }
            self.handleForegroundResume(for: view)
        }
        view.onReconnect = { [weak self, weak view] in
            guard let self, let id = self.activeID, self.browser === view else { return }
            if id == "account" { view?.reloadAccount(); return }
            self.generation += 1; self.browser?.invalidateTrust(); self.prompts.cancelInvalidRequests(); let epoch = self.generation; self.task?.cancel()
            let cleanup = self.detachTransport()
            self.task = Task { @MainActor in
                await cleanup()
                do {
                    guard self.generation == epoch else { return }
                    let row = try self.record(id); let (next, secret) = try await self.establish(row, epoch)
                    guard self.generation == epoch, self.browser === view else { return }
                    view?.load(next, password: secret, preserveCurrentPath: true)
                } catch {
                    guard self.generation == epoch, self.browser === view else { return }
                    let cleanup = self.detachTransport()
                    view?.showError(error.localizedDescription)
                    await cleanup()
                }
            }
        }
        view.onTrustInvalidated = { [weak self] in self?.prompts.cancelInvalidRequests() }
        view.onCertificate = { [weak self, weak view] identity, fingerprint, load in
            guard let self, let view, self.browser === view else { return false }
            let epoch = self.generation
            let current = { [weak self, weak view] in
                guard let self, let view else { return false }
                return self.generation == epoch && self.browser === view && view.trustLoad.isCurrent(load)
            }
            guard current() else { return false }
            do {
                if let decision = view.trustLoad.decision(identity, fingerprint) { return decision && current() }
                let previous = (try self.vault.read()["keys"] as? [String: String])?[identity]
                if previous == fingerprint { return current() }
                let accepted = await self.approve(identity, fingerprint, previous != nil, isCurrent: current)
                guard current() else { return false }
                view.trustLoad.record(accepted, identity: identity, fingerprint: fingerprint, epoch: load)
                guard accepted else { view.showError(MobileText.get("mobile.native.certificateRejected")); return false }
                try self.vault.update { updated in
                    guard current() else { return }
                    var keys = updated["keys"] as? [String: String] ?? [:]
                    if keys[identity] != fingerprint { keys[identity] = fingerprint; updated["keys"] = keys }
                }
                return current()
            } catch {
                if current() {
                    view.trustLoad.record(false, identity: identity, fingerprint: fingerprint, epoch: load)
                    view.showError(MobileText.get("mobile.native.certificateRejected"))
                }
                return false
            }
        }
        browser=view;view.modalPresentationStyle = .fullScreen
        bridge?.viewController?.present(view,animated:true)
    }
}

private final class ProjectBrowser: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, UIAdaptivePresentationControllerDelegate, UIGestureRecognizerDelegate {
    var connectionID: String?
    var requestedSession: String?
    var onSavePassword: ((String) throws -> Void)?
    var onClose: (() -> Void)?
    var onReconnect: (() -> Void)?
    var onForegroundResume: (() -> Void)?
    var onCertificate: (@MainActor (String, String, Int) async -> Bool)?
    var onTrustInvalidated: (() -> Void)?
    var isLiveForWarmResume: Bool { !closed && !reconnecting && !navigationFailed && recovery.isHidden && web != nil }
    static func storeIdentifier(for connectionID: String?) -> UUID {
        let raw = connectionID ?? "default"
        if raw == "account" {
            return UUID(uuidString: "A10C0001-7E1A-4000-8000-000000000001")!
        }
        if let parsed = UUID(uuidString: raw) {
            return parsed
        }
        let digest = Array(SHA256.hash(data: Data(("velaterm.store." + raw).utf8)))
        var bytes = Array(digest.prefix(16))
        bytes[6] = (bytes[6] & 0x0f) | 0x50
        bytes[8] = (bytes[8] & 0x3f) | 0x80
        return UUID(uuid: (
            bytes[0], bytes[1], bytes[2], bytes[3],
            bytes[4], bytes[5], bytes[6], bytes[7],
            bytes[8], bytes[9], bytes[10], bytes[11],
            bytes[12], bytes[13], bytes[14], bytes[15]
        ))
    }
    func notifyAppResumed(forceReconnect: Bool) {
        guard !closed, let web else { return }
        let script = forceReconnect
            ? "window.dispatchEvent(new Event('velaterm:app-resumed')); if (typeof window.__VELATERM_FORCE_RECONNECT__ === 'function') window.__VELATERM_FORCE_RECONNECT__();"
            : "window.dispatchEvent(new Event('velaterm:app-resumed'));"
        web.evaluateJavaScript(script, completionHandler: nil)
    }
    let trustLoad = TrustLoadState()
    private var challenges: [UUID: (Task<Void, Never>, () -> Void)] = [:]
    private var target: URL
    private var password: String
    private var web: WKWebView!
    private let message = UILabel()
    private let recovery = ConnectionRecoveryView()
    private var navigationFailed = false
    private var reconnecting = false
    private var pendingNotificationSession: String?
    private var loadTimeout: DispatchWorkItem?
    private var closed = false
    private var downloads: [ObjectIdentifier: URL] = [:]
    private lazy var backEdgePan: UIPanGestureRecognizer = {
        let recognizer = UIPanGestureRecognizer(target: self, action: #selector(handleBackEdgePan(_:)))
        recognizer.delegate = self
        recognizer.cancelsTouchesInView = true
        return recognizer
    }()
    init(url:URL,password:String,title:String) {target=url;self.password=password;super.init(nibName:nil,bundle:nil);self.title=title}
    required init?(coder:NSCoder) {fatalError("Use init(url:password:title:)")}
    func reloadAccount() {
        resetTrustLoad(); beginLoading()
        if let session = pendingNotificationSession, let current = web?.url {
            pendingNotificationSession = nil
            let next = NotificationSessionRouting.withSession(current, session: session)
            target = next
            web?.load(URLRequest(url: next))
        } else {
            web?.reload()
        }
    }
    var notificationConnection: String? {
        guard connectionID == "account" else { return connectionID }
        return NotificationSessionRouting.accountNotificationId(for: web?.url)
    }
    func matchesNotificationConnection(_ id: String, activeID: String?) -> Bool {
        NotificationSessionRouting.matchesConnection(targetId: id, activeId: activeID, webURL: web?.url)
    }
    func isViewingSession(connectionID: String, sessionID: String, activeID: String?) -> Bool {
        guard !closed, !reconnecting, !navigationFailed, recovery.isHidden, view.window != nil else { return false }
        guard matchesNotificationConnection(connectionID, activeID: activeID) else { return false }
        return NotificationSessionRouting.activeSessionId(for: web?.url) == sessionID
    }
    func openSessionFromNotification(_ session: String) {
        guard !closed, session.utf8.count <= 256 else { return }
        presentedViewController?.dismiss(animated: false)
        pendingNotificationSession = session
        if !reconnecting, recovery.isHidden, !navigationFailed, let web {
            let encoded = (try? String(data: JSONSerialization.data(withJSONObject: session, options: .fragmentsAllowed), encoding: .utf8)) ?? "\"\""
            let script = "(typeof window.__VELATERM_OPEN_SESSION__ === 'function') ? Boolean(window.__VELATERM_OPEN_SESSION__(\(encoded))) : false"
            web.evaluateJavaScript(script) { [weak self] result, _ in
                guard let self, !self.closed, !self.reconnecting else { return }
                if result as? Bool == true {
                    if self.pendingNotificationSession == session { self.pendingNotificationSession = nil }
                } else {
                    self.pendingNotificationSession = nil
                    let next = NotificationSessionRouting.withSession(web.url ?? self.target, session: session)
                    self.target = next; self.resetTrustLoad(); self.beginLoading()
                    web.load(URLRequest(url: next))
                }
            }
        } else if navigationFailed, !reconnecting {
            reconnect()
        }
    }
    override func viewDidLoad() {
        super.viewDidLoad(); view.backgroundColor = .systemBackground
        let configuration=WKWebViewConfiguration()
        configuration.websiteDataStore = WKWebsiteDataStore(forIdentifier: Self.storeIdentifier(for: connectionID))
        configuration.userContentController.addScriptMessageHandler(PageReadyMessageHandler(self), contentWorld: .page, name: "VelaPageReady")
        configuration.userContentController.addScriptMessageHandler(PasswordMessageHandler(self), contentWorld: .page, name: "VelaPassword")
        configuration.userContentController.addScriptMessageHandler(NotificationMessageHandler(self), contentWorld: .page, name: "VelaNotifications")
        configuration.userContentController.add(HapticsMessageHandler(self), contentWorld: .page, name: "VelaHaptics")
        web=WKWebView(frame:.zero,configuration:configuration);web.navigationDelegate=self;web.uiDelegate=self;web.customUserAgent=nil
        web.translatesAutoresizingMaskIntoConstraints=false;view.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo:view.safeAreaLayoutGuide.topAnchor),
            web.leadingAnchor.constraint(equalTo:view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo:view.trailingAnchor),
            web.bottomAnchor.constraint(equalTo:view.keyboardLayoutGuide.topAnchor),
        ])
        recovery.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(recovery)
        NSLayoutConstraint.activate([recovery.topAnchor.constraint(equalTo: web.topAnchor), recovery.bottomAnchor.constraint(equalTo: web.bottomAnchor), recovery.leadingAnchor.constraint(equalTo: web.leadingAnchor), recovery.trailingAnchor.constraint(equalTo: web.trailingAnchor)])
        recovery.onBack = { [weak self] in self?.close() }
        recovery.onRetry = { [weak self] in self?.reconnect() }
        view.addGestureRecognizer(backEdgePan)
        web.scrollView.panGestureRecognizer.require(toFail: backEdgePan)
        load(target, password: password, preserveCurrentPath: false)
        NotificationCenter.default.addObserver(self,selector:#selector(resumed),name:UIApplication.willEnterForegroundNotification,object:nil)
    }
    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
        guard gestureRecognizer === backEdgePan else { return true }
        return presentedViewController == nil && touch.location(in: view).x <= 24
    }
    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        guard gestureRecognizer === backEdgePan, let pan = gestureRecognizer as? UIPanGestureRecognizer else { return true }
        let velocity = pan.velocity(in: view)
        return velocity.x > 0 && abs(velocity.x) > abs(velocity.y)
    }
    @objc private func handleBackEdgePan(_ recognizer: UIPanGestureRecognizer) {
        guard recognizer.state == .ended else { return }
        let translation = recognizer.translation(in: view)
        let velocity = recognizer.velocity(in: view)
        guard translation.x > 56 || velocity.x > 500 else { return }
        performBackNavigation()
    }
    private func performBackNavigation() {
        guard !closed else { return }
        if !recovery.isHidden || navigationFailed || web == nil { close(); return }
        let script = "(typeof window.__VELATERM_HANDLE_BACK__ === 'function') ? (window.__VELATERM_HANDLE_BACK__() ? 'handled' : 'root') : 'missing'"
        web.evaluateJavaScript(script) { [weak self] result, _ in
            guard let self, !self.closed else { return }
            switch result as? String {
            case "handled":
                return
            case "root":
                if self.connectionID == "account" { self.close() }
                else if self.presentedViewController == nil { self.showConnectionPanel() }
            default:
                if self.web.canGoBack { self.web.goBack() }
                else if self.connectionID == "account" { self.close() }
                else if self.presentedViewController == nil { self.showConnectionPanel() }
            }
        }
    }
    @objc private func showConnectionPanel() {
        let details = [title ?? MobileText.get("mobile.native.currentServer"), message.text == title ? nil : message.text].compactMap { $0 }.joined(separator:"\n")
        let panel = UIAlertController(title:MobileText.get("mobile.connections"), message:details, preferredStyle:.actionSheet)
        panel.addAction(UIAlertAction(title:MobileText.get("mobile.native.reconnect"), style:.default) { [weak self] _ in self?.reconnect() })
        panel.addAction(UIAlertAction(title:MobileText.get("mobile.native.switchConnection"), style:.default) { [weak self] _ in self?.close() })
        panel.addAction(UIAlertAction(title:MobileText.get("common.cancel"), style:.cancel))
        panel.popoverPresentationController?.sourceView = view
        panel.popoverPresentationController?.sourceRect = CGRect(x:view.bounds.maxX-44,y:view.safeAreaInsets.top,width:44,height:44)
        present(panel, animated:true)
    }
    func load(_ url:URL,password:String,preserveCurrentPath:Bool=false) {
        guard !closed else { return }
        reconnecting=false; navigationFailed=false
        let pendingSession = pendingNotificationSession
        pendingNotificationSession = nil
        target = NotificationSessionRouting.resolveLoadURL(
            url,
            previousURL: web?.url,
            preserveCurrentPath: preserveCurrentPath,
            pendingNotificationSession: pendingSession
        )
        self.password=password;guard web != nil else{return}
        web.configuration.userContentController.removeAllUserScripts()
        let secret=String(data:try! JSONSerialization.data(withJSONObject:["password":password]),encoding:.utf8)!
        let origin="\(url.scheme!)://\(url.host!)\(url.port.flatMap { $0 == (url.scheme == "https" ? 443 : 80) ? nil : ":\($0)" } ?? "")"
        let expected=String(data:try! JSONSerialization.data(withJSONObject:origin,options:.fragmentsAllowed),encoding:.utf8)!
        func loadBootstrapScript(_ fileName: String) -> String {
            if let otaURL = OtaBundleManager.shared.activeBootstrapFileURL(named: fileName),
               let text = try? String(contentsOf: otaURL, encoding: .utf8) {
                return text
            }
            let base = (fileName as NSString).deletingPathExtension
            let ext = (fileName as NSString).pathExtension
            guard let bundled = Bundle.module.url(forResource: base, withExtension: ext, subdirectory: "Bootstrap") else { return "" }
            return (try? String(contentsOf: bundled, encoding: .utf8)) ?? ""
        }
        let loginScript = loadBootstrapScript("login.js")
        let notificationScript = loadBootstrapScript("notifications.js")
        let hapticsScript = loadBootstrapScript("haptics.js")
        let readinessScript = loadBootstrapScript("page-readiness.js")
        let encodedTitle = String(data: try! JSONSerialization.data(withJSONObject: title ?? "", options: .fragmentsAllowed), encoding: .utf8) ?? "\"\""
        let script="if(location.origin===\(expected)){window.__VELATERM_CONNECTION_MENU__=true;window.__VELATERM_CONNECTION_TITLE__=\(encodedTitle);window.__VLX_AUTOLOGIN__=\(secret);\(loginScript)\n\(notificationScript)\n\(hapticsScript)\n\(readinessScript)}"
        web.configuration.userContentController.addUserScript(WKUserScript(source:script,injectionTime:.atDocumentStart,forMainFrameOnly:true))
        resetTrustLoad(); beginLoading(); message.text=title;web.load(URLRequest(url:target))
    }
    private func beginLoading() {
        guard !closed else { return }
        loadTimeout?.cancel(); navigationFailed = false; recovery.showLoading()
        let timeout = DispatchWorkItem { [weak self] in
            guard let self, !self.closed, !self.navigationFailed else { return }
            self.reconnecting = false
            self.recovery.showLoading(MobileText.get("mobile.loadSlow"), allowRetry: true)
        }
        loadTimeout = timeout
        DispatchQueue.main.asyncAfter(deadline: .now() + 30, execute: timeout)
    }
    func pageReady(_ message: WKScriptMessage, reply: @escaping (Any?, String?) -> Void) {
        let origin = message.frameInfo.securityOrigin
        guard !closed, !navigationFailed, message.frameInfo.isMainFrame,
              origin.protocol == target.scheme, origin.host == target.host,
              (origin.port == 0 ? (origin.protocol == "https" ? 443 : 80) : origin.port) == (target.port ?? (target.scheme == "https" ? 443 : 80)),
              (message.body as? [String: Any])?["ready"] as? Bool == true else { reply(nil, "Page unavailable"); return }
        loadTimeout?.cancel(); loadTimeout = nil; recovery.isHidden = true; reconnecting = false
        reply(true, nil)
        if let session = pendingNotificationSession {
            openSessionFromNotification(session)
        }
    }
    private func resetTrustLoad() {
        trustLoad.begin(); cancelChallenges()
    }
    private func cancelChallenges() {
        let pending = challenges; challenges.removeAll()
        for (_, (task, cancel)) in pending { task.cancel(); cancel() }
        onTrustInvalidated?()
    }
    func invalidateTrust() {
        trustLoad.close(); cancelChallenges()
    }
    func stopLoading() {
        invalidateTrust()
        closed = true; loadTimeout?.cancel(); loadTimeout = nil; web?.stopLoading()
    }
    func notification(_ message: WKScriptMessage, reply: @escaping (Any?, String?) -> Void) {
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.protocol == target.scheme, origin.host == target.host,
              (origin.port == 0 ? (origin.protocol == "https" ? 443 : 80) : origin.port) == (target.port ?? (target.scheme == "https" ? 443 : 80)),
              !closed, let body = message.body as? [String: Any], let connectionID = notificationConnection else { reply(nil, "Notifications unavailable"); return }
        switch body["action"] as? String {
        case "permission": TaskNotifications.shared.permission(request: body["request"] as? Bool == true) { value in DispatchQueue.main.async { reply(value, nil) } }
        case "send": Task {
            if await PushRegistration.shared.isBound(connectionID) { await MainActor.run { reply(true, nil) }; return }
            TaskNotifications.shared.send(connectionID: connectionID, body: body) { error in DispatchQueue.main.async { reply(error == nil ? true : nil, error) } }
        }
        case "subscription": Task {
            do { let value = try await PushRegistration.shared.subscription(connectionID); await MainActor.run {
                guard !self.closed, self.notificationConnection == connectionID else { reply(nil, "Notifications unavailable"); return }
                reply(value, nil)
            } }
            catch { await MainActor.run { reply(nil, (error as? PushFailure)?.code ?? "PUSH_RELAY_UNAVAILABLE") } }
        }
        case "bound": Task {
            do { try await PushRegistration.shared.bound(connectionID, active: body["active"] as? Bool == true); await MainActor.run { reply(true, nil) } }
            catch { await MainActor.run { reply(nil, "PUSH_STORAGE_FAILED") } }
        }
        case "dismiss":
            TaskNotifications.shared.dismiss(connectionID: connectionID, sessionID: body["sessionId"] as? String ?? "")
            reply(true, nil)
        default: reply(nil, "Unknown notification action")
        }
    }
    func savePassword(_ message: WKScriptMessage, reply: @escaping (Any?, String?) -> Void) {
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.protocol == target.scheme, origin.host == target.host,
              (origin.port == 0 ? (origin.protocol == "https" ? 443 : 80) : origin.port) == (target.port ?? (target.scheme == "https" ? 443 : 80)),
              let body = message.body as? [String: Any], let value = body["password"] as? String, value.utf8.count <= 4096,
              let save = onSavePassword else { reply(nil, "Password storage unavailable"); return }
        do { try save(value); password = value; reply(true, nil) }
        catch { reply(nil, "Password storage failed") }
    }
    func showError(_ text:String) {
        guard !closed else { return }
        loadTimeout?.cancel(); loadTimeout = nil
        reconnecting=false; navigationFailed=true; message.text=text
        recovery.show(text); view.endEditing(true)
    }
    private func showDownloadError(_ text: String) {
        message.text = text
        let alert = UIAlertController(title: MobileText.get("mobile.native.downloadFailedTitle"), message: text, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: MobileText.get("mobile.native.ok"), style: .cancel))
        if presentedViewController == nil { present(alert, animated: true) }
    }
    @objc private func resumed() { onForegroundResume?() }
    @objc private func reconnect() {
        guard !closed, !reconnecting else{return}; reconnecting=true
        web.stopLoading(); beginLoading()
        onReconnect?()
    }
    @objc private func close() {stopLoading(); dismiss(animated:false);onClose?()}
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        guard let url=action.request.url else {decisionHandler(.cancel);return}
        if url.scheme == "velaterm-ui", url.host == "close", action.targetFrame?.isMainFrame == true {
            decisionHandler(.cancel); close(); return
        }
        if url.scheme == "velaterm-ui", url.host == "connections", action.targetFrame?.isMainFrame == true {
            decisionHandler(.cancel)
            if presentedViewController == nil { showConnectionPanel() }
            return
        }
        let sameOrigin=url.scheme==target.scheme && url.host==target.host && (url.port ?? (url.scheme=="https" ? 443:80)) == (target.port ?? (target.scheme=="https" ? 443:80))
        let localDownload=action.shouldPerformDownload && ["blob","data"].contains(url.scheme ?? "")
        if sameOrigin, action.targetFrame?.isMainFrame == true, connectionID == "account", url.path.hasPrefix("/r/"),
           let session = requestedSession {
            requestedSession = nil
            if session.range(of: "^[A-Za-z0-9_-]{1,128}$", options: .regularExpression) != nil {
                let next = NotificationSessionRouting.withSession(url, session: session)
                decisionHandler(.cancel); webView.load(URLRequest(url: next)); return
            }
        }
        let allowed=sameOrigin || localDownload
        if !allowed && action.targetFrame?.isMainFrame != false {message.text=MobileText.get("mobile.native.navigationBlocked", ["host": url.host ?? url.scheme ?? ""])}
        decisionHandler(allowed ? (action.shouldPerformDownload ? .download:.allow):.cancel)
    }
    func webView(_ webView:WKWebView,decidePolicyFor response:WKNavigationResponse,decisionHandler:@escaping(WKNavigationResponsePolicy)->Void) {
        if response.isForMainFrame, let http = response.response as? HTTPURLResponse, http.statusCode >= 400 {
            showError(MobileText.get("mobile.native.pageUnavailable", ["code": String(http.statusCode)]))
            decisionHandler(.cancel); return
        }
        decisionHandler(response.canShowMIMEType ? .allow:.download)
    }
    func webView(_ webView:WKWebView,navigationAction:WKNavigationAction,didBecome download:WKDownload) {download.delegate=self}
    func webView(_ webView:WKWebView,navigationResponse:WKNavigationResponse,didBecome download:WKDownload) {download.delegate=self}
    func download(_ download:WKDownload,decideDestinationUsing response:URLResponse,suggestedFilename:String,completionHandler:@escaping(URL?)->Void) {
        do {
            let directory=FileManager.default.temporaryDirectory.appendingPathComponent("vela-download-"+UUID().uuidString,isDirectory:true)
            try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true)
            let name=(suggestedFilename as NSString).lastPathComponent
            let file=directory.appendingPathComponent(name.isEmpty || name=="." || name==".." ? "download":name)
            downloads[ObjectIdentifier(download)]=file;completionHandler(file)
        } catch {showDownloadError(MobileText.get("mobile.native.downloadCreateFailed"));completionHandler(nil)}
    }
    func downloadDidFinish(_ download:WKDownload) {
        guard let file=downloads.removeValue(forKey:ObjectIdentifier(download)) else{return}
        let picker=UIActivityViewController(activityItems:[file],applicationActivities:nil)
        picker.completionWithItemsHandler={_,_,_,_ in try? FileManager.default.removeItem(at:file.deletingLastPathComponent())}
        picker.popoverPresentationController?.sourceView=view;present(picker,animated:true)
    }
    func download(_ download:WKDownload,didFailWithError error:Error,resumeData:Data?) {
        if let file=downloads.removeValue(forKey:ObjectIdentifier(download)) {try? FileManager.default.removeItem(at:file.deletingLastPathComponent())}
        showDownloadError(MobileText.get("mobile.native.downloadFileFailed"))
    }
    func webView(_ webView:WKWebView,runJavaScriptAlertPanelWithMessage text:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping()->Void) {
        let alert=UIAlertController(title:title,message:text,preferredStyle:.alert)
        alert.addAction(UIAlertAction(title:MobileText.get("mobile.native.ok"),style:.default){_ in completionHandler()});present(alert,animated:true)
    }
    func webView(_ webView:WKWebView,runJavaScriptConfirmPanelWithMessage text:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(Bool)->Void) {
        let alert=UIAlertController(title:title,message:text,preferredStyle:.alert)
        alert.addAction(UIAlertAction(title:MobileText.get("common.cancel"),style:.cancel){_ in completionHandler(false)})
        alert.addAction(UIAlertAction(title:MobileText.get("mobile.native.ok"),style:.default){_ in completionHandler(true)});present(alert,animated:true)
    }
    func webView(_ webView:WKWebView,runJavaScriptTextInputPanelWithPrompt prompt:String,defaultText:String?,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(String?)->Void) {
        let alert=UIAlertController(title:title,message:prompt,preferredStyle:.alert);alert.addTextField{$0.text=defaultText}
        alert.addAction(UIAlertAction(title:MobileText.get("common.cancel"),style:.cancel){_ in completionHandler(nil)})
        alert.addAction(UIAlertAction(title:MobileText.get("mobile.native.ok"),style:.default){_ in completionHandler(alert.textFields?.first?.text)});present(alert,animated:true)
    }
    func webView(_ webView:WKWebView,createWebViewWith configuration:WKWebViewConfiguration,for action:WKNavigationAction,windowFeatures:WKWindowFeatures)->WKWebView? {
        if action.targetFrame == nil,let url=action.request.url,url.scheme==target.scheme,url.host==target.host,(url.port ?? (url.scheme=="https" ? 443:80))==(target.port ?? (target.scheme=="https" ? 443:80)) {webView.load(action.request)}
        return nil
    }
    func webView(_ webView:WKWebView,didReceive challenge:URLAuthenticationChallenge,completionHandler:@escaping(URLSession.AuthChallengeDisposition,URLCredential?)->Void) {
        guard !closed, trustLoad.isCurrent(trustLoad.generation), webView === web else { completionHandler(.cancelAuthenticationChallenge, nil); return }
        guard challenge.protectionSpace.authenticationMethod==NSURLAuthenticationMethodServerTrust,
              challenge.protectionSpace.host==target.host,
              challenge.protectionSpace.port==(target.port ?? 443),
              let trust=challenge.protectionSpace.serverTrust else {completionHandler(.performDefaultHandling,nil);return}
        if SecTrustEvaluateWithError(trust,nil) {completionHandler(.performDefaultHandling,nil);return}
        guard let chain=SecTrustCopyCertificateChain(trust) as? [SecCertificate],let leaf=chain.first else {completionHandler(.cancelAuthenticationChallenge,nil);return}
        let fingerprint="SHA256:"+Data(SHA256.hash(data:SecCertificateCopyData(leaf) as Data)).base64EncodedString().replacingOccurrences(of:"=",with:"")
        let identity="tls:https://\(target.host!):\(target.port ?? 443)"
        guard !closed else { completionHandler(.cancelAuthenticationChallenge, nil); return }
        let load = trustLoad.generation
        if trustLoad.decision(identity, fingerprint) == false { completionHandler(.cancelAuthenticationChallenge, nil); return }
        let id = UUID()
        let task = Task { @MainActor in
            let accepted = await onCertificate?(identity, fingerprint, load) ?? false
            guard challenges.removeValue(forKey: id) != nil else { return }
            let current = trustLoad.isCurrent(load) && !Task.isCancelled
            if current { trustLoad.record(accepted, identity: identity, fingerprint: fingerprint, epoch: load) }
            completionHandler(accepted && current ? .useCredential : .cancelAuthenticationChallenge,
                              accepted && current ? URLCredential(trust: trust) : nil)
        }
        challenges[id] = (task, { completionHandler(.cancelAuthenticationChallenge, nil) })
    }

    private func failedNavigation(_ error: Error) {
        let failure = error as NSError
        if failure.domain == NSURLErrorDomain && failure.code == NSURLErrorCancelled { return }
        // The first failure of a load owns the page; a declined fingerprint prompt has already explained itself.
        if navigationFailed { return }
        // Append the system sentence (already localized by iOS) plus domain and code so the real cause is visible on the page.
        showError(MobileText.get("mobile.native.pageLoadFailedReason", ["reason": failure.localizedDescription, "domain": failure.domain, "code": String(failure.code)]))
    }
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error) { failedNavigation(error) }
    func webView(_ webView:WKWebView,didFail navigation:WKNavigation!,withError error:Error) { failedNavigation(error) }
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        guard !closed, !navigationFailed else { return }
        if recovery.isHidden { resetTrustLoad() }
        beginLoading()
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { invalidateTrust(); showError(MobileText.get("mobile.native.pageTerminated")) }
    func haptic(_ message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        guard !closed, message.frameInfo.isMainFrame,
              origin.protocol == target.scheme, origin.host == target.host,
              (origin.port == 0 ? (origin.protocol == "https" ? 443 : 80) : origin.port) == (target.port ?? (target.scheme == "https" ? 443 : 80)),
              let body = message.body as? [String: Any], let kind = body["kind"] as? String else { return }
        switch kind {
        case "light":
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        case "medium":
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        case "selection":
            UISelectionFeedbackGenerator().selectionChanged()
        case "success":
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "error":
            UINotificationFeedbackGenerator().notificationOccurred(.error)
        default:
            break
        }
    }
    deinit {loadTimeout?.cancel(); NotificationCenter.default.removeObserver(self)}
}

private final class HapticsMessageHandler: NSObject, WKScriptMessageHandler {
    weak var browser: ProjectBrowser?
    init(_ browser: ProjectBrowser) { self.browser = browser }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        browser?.haptic(message)
    }
}

// WKUserContentController retains its handlers; keep the browser reference weak.
private final class PasswordMessageHandler: NSObject, WKScriptMessageHandlerWithReply {
    weak var browser: ProjectBrowser?
    init(_ browser: ProjectBrowser) { self.browser = browser }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard let browser else { replyHandler(nil, "Connection closed"); return }
        browser.savePassword(message, reply: replyHandler)
    }
}

private final class NotificationMessageHandler: NSObject, WKScriptMessageHandlerWithReply {
    weak var browser: ProjectBrowser?
    init(_ browser: ProjectBrowser) { self.browser = browser }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard let browser else { replyHandler(nil, "Connection closed"); return }
        browser.notification(message, reply: replyHandler)
    }
}

private final class PageReadyMessageHandler: NSObject, WKScriptMessageHandlerWithReply {
    weak var browser: ProjectBrowser?
    init(_ browser: ProjectBrowser) { self.browser = browser }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard let browser else { replyHandler(nil, "Connection closed"); return }
        browser.pageReady(message, reply: replyHandler)
    }
}
