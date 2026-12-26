import Capacitor
import CryptoKit
import Foundation
import os
import UIKit

private let otaLog = Logger(subsystem: "com.velaterm.mobile", category: "OtaBundleManager")

private struct OtaPersistedState: Codable {
    var binaryFingerprint: String
    var activeVersion: String?
    var pendingVersion: String?
    var rolledBackVersion: String?
    var bootFailCount: Int
}

public struct OtaManifestFile: Codable, Equatable, Sendable {
    public let path: String
    public let size: Int
    public let sha256: String

    public init(path: String, size: Int, sha256: String) {
        self.path = path
        self.size = size
        self.sha256 = sha256
    }
}

public struct OtaManifest: Codable, Equatable, Sendable {
    public let schemaVersion: Int?
    public let bundleVersion: String
    public let minNativeVersion: String
    public let builtAt: String?
    public let signature: String
    public let files: [OtaManifestFile]

    public init(
        schemaVersion: Int? = 1,
        bundleVersion: String,
        minNativeVersion: String,
        builtAt: String? = nil,
        signature: String,
        files: [OtaManifestFile]
    ) {
        self.schemaVersion = schemaVersion
        self.bundleVersion = bundleVersion
        self.minNativeVersion = minNativeVersion
        self.builtAt = builtAt
        self.signature = signature
        self.files = files
    }
}

private actor OtaSyncGate {
    private var busy = false
    func tryEnter() -> Bool {
        if busy { return false }
        busy = true
        return true
    }
    func leave() {
        busy = false
    }
}

private final class OtaDownloadProgressTracker: @unchecked Sendable {
    private let lock = NSLock()
    private let bundleVersion: String
    private let totalBytes: Int
    private let totalFiles: Int
    private let onProgress: (([String: Any]) -> Void)?
    private var completedBytes = 0
    private var completedFiles = 0
    private var lastEmitAt: TimeInterval = 0

    init(
        bundleVersion: String,
        totalBytes: Int,
        totalFiles: Int,
        onProgress: (([String: Any]) -> Void)?
    ) {
        self.bundleVersion = bundleVersion
        self.totalBytes = max(1, totalBytes)
        self.totalFiles = max(1, totalFiles)
        self.onProgress = onProgress
    }

    func emitStart() {
        guard let onProgress else { return }
        lock.lock()
        lastEmitAt = ProcessInfo.processInfo.systemUptime
        let payload = buildPayloadLocked(progress: 0.0)
        lock.unlock()
        onProgress(payload)
    }

    func addBytes(_ delta: Int) {
        guard delta > 0, let onProgress else { return }
        var payload: [String: Any]?
        lock.lock()
        completedBytes = min(totalBytes, completedBytes + delta)
        let now = ProcessInfo.processInfo.systemUptime
        if now - lastEmitAt >= 0.06 {
            lastEmitAt = now
            let ratio = min(0.99, Double(completedBytes) / Double(totalBytes))
            payload = buildPayloadLocked(progress: ratio)
        }
        lock.unlock()
        if let payload { onProgress(payload) }
    }

    func markFileDone(remainingBytes: Int) {
        guard let onProgress else { return }
        var payload: [String: Any]?
        lock.lock()
        if remainingBytes > 0 {
            completedBytes = min(totalBytes, completedBytes + remainingBytes)
        }
        completedFiles = min(totalFiles, completedFiles + 1)
        let now = ProcessInfo.processInfo.systemUptime
        if completedFiles >= totalFiles || now - lastEmitAt >= 0.06 {
            lastEmitAt = now
            let ratio = min(0.99, Double(completedBytes) / Double(totalBytes))
            payload = buildPayloadLocked(progress: ratio)
        }
        lock.unlock()
        if let payload { onProgress(payload) }
    }

    func emitComplete() {
        guard let onProgress else { return }
        lock.lock()
        completedBytes = totalBytes
        completedFiles = totalFiles
        let payload = buildPayloadLocked(progress: 1.0)
        lock.unlock()
        onProgress(payload)
    }

    private func buildPayloadLocked(progress: Double) -> [String: Any] {
        [
            "stage": "downloading",
            "bundleVersion": bundleVersion,
            "progress": progress,
            "completedBytes": completedBytes,
            "totalBytes": totalBytes,
            "completedFiles": completedFiles,
            "totalFiles": totalFiles,
        ]
    }
}

private final class OtaBatchDownloader: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    private final class TaskState {
        var buffer = Data()
        var statusCode = 0
        let onChunk: (Int) -> Void
        let continuation: CheckedContinuation<Data, Error>
        var resumed = false

        init(onChunk: @escaping (Int) -> Void, continuation: CheckedContinuation<Data, Error>) {
            self.onChunk = onChunk
            self.continuation = continuation
        }
    }

    private let lock = NSLock()
    private var states: [Int: TaskState] = [:]
    private var session: URLSession!

    init(configuration: URLSessionConfiguration) {
        super.init()
        let copy = (configuration.copy() as? URLSessionConfiguration) ?? .ephemeral
        self.session = URLSession(configuration: copy, delegate: self, delegateQueue: nil)
    }

    func fetch(url: URL, onChunk: @escaping (Int) -> Void) async throws -> Data {
        let task = session.dataTask(with: url)
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                let state = TaskState(onChunk: onChunk, continuation: continuation)
                lock.lock()
                states[task.taskIdentifier] = state
                lock.unlock()
                task.resume()
            }
        } onCancel: {
            task.cancel()
        }
    }

    func invalidate() {
        session.finishTasksAndInvalidate()
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse, completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        let code = (response as? HTTPURLResponse)?.statusCode ?? 0
        lock.lock()
        states[dataTask.taskIdentifier]?.statusCode = code
        lock.unlock()
        completionHandler(code == 200 ? .allow : .cancel)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        lock.lock()
        let state = states[dataTask.taskIdentifier]
        state?.buffer.append(data)
        let cb = state?.onChunk
        lock.unlock()
        cb?(data.count)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        lock.lock()
        let state = states.removeValue(forKey: task.taskIdentifier)
        lock.unlock()
        guard let state, !state.resumed else { return }
        state.resumed = true
        if let error {
            state.continuation.resume(throwing: error)
        } else if state.statusCode != 200 {
            state.continuation.resume(throwing: URLError(.badServerResponse))
        } else {
            state.continuation.resume(returning: state.buffer)
        }
    }
}

/// Self-hosted ECDSA P-256 signed incremental OTA bundle manager for iOS.
/// Serves both Capacitor web assets and `bootstrap/` helper scripts with a 12-second
/// boot watchdog that automatically rolls back to the built-in `public/` bundle on failure.
public final class OtaBundleManager {
    public static let shared = OtaBundleManager()

    public static let defaultPublicKeySpkiB64 =
        "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEVPQiwf3PV6J+MPPKx4EevxLXW42yqNjQvR2Gl8ks5CvqNU/QNgfsFcKwpMR7zbwbMqUPMdvLnJslpK5vQp+osg=="
    private static let trustedOrigins = ["https://dl.velaterm.com/", "https://dl.velaterm.cn/"]
    private static let maxBootFailures = 2
    private static let watchdogSeconds: TimeInterval = 12.0

    private let stateLock = NSLock()
    private let syncGate = OtaSyncGate()
    private weak var viewController: CAPBridgeViewController?
    private var watchdogWorkItem: DispatchWorkItem?
    private let customRootURL: URL?

    public init(rootURL: URL? = nil) {
        self.customRootURL = rootURL
    }

    public var nativeVersion: String {
        (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "0.1.3"
    }

    private var builtInContentVersion: String {
        Self.normalizeThreePartVersion(nativeVersion)
    }

    private var binaryFingerprint: String {
        let shortVer = nativeVersion
        let buildVer = (Bundle.main.infoDictionary?["CFBundleVersion"] as? String) ?? "0"
        return "\(shortVer)+\(buildVer)"
    }

    private var publicKeySpkiB64: String {
        if let custom = Bundle.main.object(forInfoDictionaryKey: "VELA_MOBILE_OTA_PUBLIC_KEY") as? String,
           !custom.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return custom.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        return Self.defaultPublicKeySpkiB64
    }

    private var otaRoot: URL {
        if let customRootURL {
            try? FileManager.default.createDirectory(at: customRootURL, withIntermediateDirectories: true)
            return customRootURL
        }
        var url = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Ota", isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? url.setResourceValues(values)
        return url
    }

    private var bundlesRoot: URL {
        let url = otaRoot.appendingPathComponent("bundles", isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    private var stagingRoot: URL {
        let url = otaRoot.appendingPathComponent("staging", isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    private var stateFileURL: URL {
        otaRoot.appendingPathComponent("state.json")
    }

    private var builtInPublicURL: URL? {
        Bundle.main.url(forResource: "public", withExtension: nil)
    }

    private var builtInBootstrapURL: URL? {
        Bundle.module.url(forResource: "Bootstrap", withExtension: nil)
    }

    public func attachViewController(_ vc: CAPBridgeViewController) {
        stateLock.lock()
        viewController = vc
        stateLock.unlock()
    }

    /// Resolves a bootstrap resource from the active verified OTA bundle when available.
    public func activeBootstrapFileURL(named name: String) -> URL? {
        guard Self.isSafeRelativePath(name) else { return nil }
        stateLock.lock()
        let active = loadStateLocked().activeVersion
        stateLock.unlock()
        guard let active else { return nil }
        let file = bundlesRoot
            .appendingPathComponent(active, isDirectory: true)
            .appendingPathComponent("bootstrap", isDirectory: true)
            .appendingPathComponent(name)
        return FileManager.default.fileExists(atPath: file.path) ? file : nil
    }

    /// Synchronously resolves the startup bundle directory for MainViewController.instanceDescriptor().
    public func resolveBootBundleURL() -> URL? {
        stateLock.lock()
        defer { stateLock.unlock() }

        var state = loadStateLocked()

        if let pending = state.pendingVersion {
            let pendingDir = bundlesRoot.appendingPathComponent(pending, isDirectory: true)
            if hasValidEntryHtml(pendingDir) {
                state.activeVersion = pending
                state.pendingVersion = nil
                state.bootFailCount = 0
            } else {
                state.pendingVersion = nil
            }
            saveStateLocked(state)
        }

        guard let active = state.activeVersion else {
            return nil
        }

        let activeDir = bundlesRoot.appendingPathComponent(active, isDirectory: true)
        if !hasValidEntryHtml(activeDir) || state.bootFailCount >= Self.maxBootFailures {
            otaLog.error("OTA rollback triggered on boot for version \(active, privacy: .public) (fails=\(state.bootFailCount))")
            state.rolledBackVersion = active
            state.activeVersion = nil
            state.bootFailCount = 0
            saveStateLocked(state)
            try? FileManager.default.removeItem(at: activeDir)
            return nil
        }

        state.bootFailCount += 1
        saveStateLocked(state)
        armWatchdogLocked(forVersion: active)
        return activeDir
    }

    public func confirmBoot() {
        stateLock.lock()
        defer { stateLock.unlock() }
        watchdogWorkItem?.cancel()
        watchdogWorkItem = nil
        var state = loadStateLocked()
        if state.bootFailCount != 0 {
            state.bootFailCount = 0
            saveStateLocked(state)
        }
    }

    public func statusPayload() -> [String: Any] {
        stateLock.lock()
        let state = loadStateLocked()
        stateLock.unlock()
        let contentVer = state.activeVersion ?? builtInContentVersion
        var res: [String: Any] = [
            "supported": true,
            "nativeVersion": nativeVersion,
            "contentVersion": contentVer,
        ]
        res["activeBundleVersion"] = state.activeVersion ?? NSNull()
        res["pendingBundleVersion"] = state.pendingVersion ?? NSNull()
        res["rolledBackVersion"] = state.rolledBackVersion ?? NSNull()
        return res
    }

    @MainActor
    public func applyPendingBundleOnMain() -> [String: Any] {
        stateLock.lock()
        var state = loadStateLocked()
        guard let pending = state.pendingVersion else {
            let active = state.activeVersion
            stateLock.unlock()
            return ["applied": false, "activeBundleVersion": active ?? NSNull()]
        }
        let dir = bundlesRoot.appendingPathComponent(pending, isDirectory: true)
        guard hasValidEntryHtml(dir), let vc = viewController else {
            state.pendingVersion = nil
            saveStateLocked(state)
            stateLock.unlock()
            return ["applied": false]
        }
        state.activeVersion = pending
        state.pendingVersion = nil
        state.bootFailCount = 1
        saveStateLocked(state)
        armWatchdogLocked(forVersion: pending)
        pruneUnusedBundlesLocked(keep: [pending])
        stateLock.unlock()

        MobileText.reload()
        vc.setServerBasePath(path: dir.path)
        return ["applied": true, "activeBundleVersion": pending]
    }

    public func syncBundle(
        baseUrls: [String],
        session: URLSession = .shared,
        onProgress: (([String: Any]) -> Void)? = nil
    ) async -> [String: Any] {
        let validBases = baseUrls
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "/")) }
            .filter { Self.isTrustedBaseURL($0) }
        guard !validBases.isEmpty else {
            return ["status": "skipped"]
        }
        guard await syncGate.tryEnter() else {
            return ["status": "busy"]
        }
        defer {
            Task { await syncGate.leave() }
        }

        var fetchedManifest: (OtaManifest, String)?
        var lastError = "manifest_unavailable"
        for base in validBases {
            guard let mfURL = URL(string: "\(base)/manifest.json") else { continue }
            var req = URLRequest(url: mfURL)
            req.cachePolicy = .reloadIgnoringLocalCacheData
            req.timeoutInterval = 15
            do {
                let (mData, mResp) = try await session.data(for: req)
                let code = (mResp as? HTTPURLResponse)?.statusCode ?? 0
                if code == 404 {
                    lastError = "none"
                    continue
                }
                guard code == 200 else {
                    lastError = "http_\(code)"
                    continue
                }
                let manifest = try JSONDecoder().decode(OtaManifest.self, from: mData)
                fetchedManifest = (manifest, base)
                break
            } catch {
                lastError = "network_error"
                continue
            }
        }

        guard let (manifest, activeBase) = fetchedManifest else {
            return lastError == "none" ? ["status": "none"] : ["status": "error", "reason": lastError]
        }

        guard Self.isSafeVersion(manifest.bundleVersion),
              Self.isSafeVersion(manifest.minNativeVersion),
              !manifest.files.isEmpty else {
            return ["status": "invalid_manifest"]
        }

        guard Self.isVersionCompatible(native: nativeVersion, minRequired: manifest.minNativeVersion) else {
            return [
                "status": "incompatible_native",
                "bundleVersion": manifest.bundleVersion,
                "minNativeVersion": manifest.minNativeVersion,
            ]
        }

        let snapshot: OtaPersistedState = {
            stateLock.lock()
            defer { stateLock.unlock() }
            return loadStateLocked()
        }()

        if manifest.bundleVersion == snapshot.activeVersion || manifest.bundleVersion == snapshot.pendingVersion {
            return ["status": "up_to_date", "bundleVersion": manifest.bundleVersion]
        }
        if manifest.bundleVersion == snapshot.rolledBackVersion {
            return ["status": "rolled_back", "bundleVersion": manifest.bundleVersion]
        }

        let currentEffective = [builtInContentVersion, snapshot.activeVersion, snapshot.pendingVersion]
            .compactMap { $0 }
            .reduce(builtInContentVersion) { acc, candidate in
                Self.compareVersions(candidate, acc) > 0 ? candidate : acc
            }
        if Self.compareVersions(manifest.bundleVersion, currentEffective) <= 0 {
            return ["status": "up_to_date", "bundleVersion": manifest.bundleVersion]
        }

        guard Self.verifySignature(manifest: manifest, publicKeySpkiB64: publicKeySpkiB64) else {
            otaLog.error("OTA signature verification failed for \(manifest.bundleVersion, privacy: .public)")
            return ["status": "invalid_signature", "bundleVersion": manifest.bundleVersion]
        }

        for f in manifest.files {
            guard Self.isSafeRelativePath(f.path), f.size >= 0, f.sha256.count == 64 else {
                return ["status": "invalid_manifest"]
            }
        }
        guard manifest.files.contains(where: { $0.path == "index.html" }) else {
            return ["status": "invalid_manifest"]
        }

        if snapshot.activeVersion == nil,
           let builtIn = builtInPublicURL,
           Self.directoryMatchesAllFiles(publicDir: builtIn, bootstrapDir: builtInBootstrapURL, files: manifest.files) {
            return ["status": "up_to_date", "bundleVersion": manifest.bundleVersion]
        }

        do {
            let stageDir = stagingRoot.appendingPathComponent(manifest.bundleVersion, isDirectory: true)
            let finalDir = bundlesRoot.appendingPathComponent(manifest.bundleVersion, isDirectory: true)
            try? FileManager.default.removeItem(at: stageDir)
            try FileManager.default.createDirectory(at: stageDir, withIntermediateDirectories: true)

            let activeDir = snapshot.activeVersion.map { bundlesRoot.appendingPathComponent($0, isDirectory: true) }
            let builtInDir = builtInPublicURL
            let builtInBoot = builtInBootstrapURL

            var downloadFiles: [OtaManifestFile] = []
            for f in manifest.files {
                if try !Self.tryReuseLocalFile(
                    f,
                    activeDir: activeDir,
                    builtInPublicDir: builtInDir,
                    builtInBootstrapDir: builtInBoot,
                    stageDir: stageDir
                ) {
                    downloadFiles.append(f)
                }
            }

            if !downloadFiles.isEmpty {
                let totalBytes = max(1, downloadFiles.reduce(0) { $0 + $1.size })
                let tracker = OtaDownloadProgressTracker(
                    bundleVersion: manifest.bundleVersion,
                    totalBytes: totalBytes,
                    totalFiles: downloadFiles.count,
                    onProgress: onProgress
                )
                tracker.emitStart()

                let downloader = OtaBatchDownloader(configuration: session.configuration)
                defer { downloader.invalidate() }

                try await withThrowingTaskGroup(of: Void.self) { group in
                    var queue = downloadFiles[...]
                    for _ in 0..<4 {
                        guard let f = queue.popFirst() else { break }
                        group.addTask {
                            try await Self.downloadFile(
                                f,
                                baseStr: activeBase,
                                stageDir: stageDir,
                                downloader: downloader,
                                tracker: tracker
                            )
                        }
                    }
                    while try await group.next() != nil {
                        if let f = queue.popFirst() {
                            group.addTask {
                                try await Self.downloadFile(
                                    f,
                                    baseStr: activeBase,
                                    stageDir: stageDir,
                                    downloader: downloader,
                                    tracker: tracker
                                )
                            }
                        }
                    }
                }
                tracker.emitComplete()
            }

            if let builtInDir {
                for shim in ["cordova.js", "cordova_plugins.js"] {
                    let dst = stageDir.appendingPathComponent(shim)
                    let src = builtInDir.appendingPathComponent(shim)
                    if !FileManager.default.fileExists(atPath: dst.path),
                       FileManager.default.fileExists(atPath: src.path) {
                        try? FileManager.default.copyItem(at: src, to: dst)
                    }
                }
            }

            guard hasValidEntryHtml(stageDir) else {
                try? FileManager.default.removeItem(at: stageDir)
                return ["status": "error", "reason": "missing_index"]
            }

            try? FileManager.default.removeItem(at: finalDir)
            try FileManager.default.moveItem(at: stageDir, to: finalDir)

            stateLock.lock()
            var nextState = loadStateLocked()
            nextState.pendingVersion = manifest.bundleVersion
            saveStateLocked(nextState)
            let keep = [nextState.activeVersion, nextState.pendingVersion].compactMap { $0 }
            pruneUnusedBundlesLocked(keep: keep)
            stateLock.unlock()

            return [
                "status": "downloaded",
                "bundleVersion": manifest.bundleVersion,
            ]
        } catch {
            otaLog.error("OTA syncBundle failed: \(error.localizedDescription, privacy: .public)")
            return ["status": "error", "reason": "sync_failed"]
        }
    }

    // MARK: - Internal Helpers

    private func armWatchdogLocked(forVersion version: String) {
        watchdogWorkItem?.cancel()
        let item = DispatchWorkItem { [weak self] in
            self?.handleWatchdogTimeout(expectedVersion: version)
        }
        watchdogWorkItem = item
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.watchdogSeconds, execute: item)
    }

    private func handleWatchdogTimeout(expectedVersion: String) {
        var vcToReload: CAPBridgeViewController?
        var builtInPath: String?

        stateLock.lock()
        var state = loadStateLocked()
        if state.activeVersion == expectedVersion && state.bootFailCount > 0 {
            otaLog.error("OTA 12s watchdog timeout; rolling back \(expectedVersion, privacy: .public) to built-in bundle")
            let brokenDir = bundlesRoot.appendingPathComponent(expectedVersion, isDirectory: true)
            state.rolledBackVersion = expectedVersion
            state.activeVersion = nil
            state.bootFailCount = 0
            saveStateLocked(state)
            try? FileManager.default.removeItem(at: brokenDir)
            vcToReload = viewController
            builtInPath = builtInPublicURL?.path
        }
        watchdogWorkItem = nil
        stateLock.unlock()

        MobileText.reload()
        if let vc = vcToReload, let path = builtInPath {
            vc.setServerBasePath(path: path)
        }
    }

    private func loadStateLocked() -> OtaPersistedState {
        let fp = binaryFingerprint
        if let data = try? Data(contentsOf: stateFileURL),
           let decoded = try? JSONDecoder().decode(OtaPersistedState.self, from: data) {
            if decoded.binaryFingerprint == fp {
                return decoded
            }
            // Native binary upgraded or rebuilt: clear stale OTA bundles cleanly.
            try? FileManager.default.removeItem(at: bundlesRoot)
            try? FileManager.default.removeItem(at: stagingRoot)
        }
        let fresh = OtaPersistedState(
            binaryFingerprint: fp,
            activeVersion: nil,
            pendingVersion: nil,
            rolledBackVersion: nil,
            bootFailCount: 0
        )
        saveStateLocked(fresh)
        return fresh
    }

    private func saveStateLocked(_ state: OtaPersistedState) {
        if let data = try? JSONEncoder().encode(state) {
            try? data.write(to: stateFileURL, options: .atomic)
        }
    }

    private func pruneUnusedBundlesLocked(keep: [String]) {
        let keepSet = Set(keep)
        let dirs = (try? FileManager.default.contentsOfDirectory(at: bundlesRoot, includingPropertiesForKeys: nil)) ?? []
        for d in dirs where !keepSet.contains(d.lastPathComponent) {
            try? FileManager.default.removeItem(at: d)
        }
    }

    private func hasValidEntryHtml(_ dir: URL) -> Bool {
        let indexFile = dir.appendingPathComponent("index.html")
        guard let attrs = try? FileManager.default.attributesOfItem(atPath: indexFile.path),
              let size = attrs[.size] as? NSNumber else {
            return false
        }
        return size.intValue > 32
    }

    private static func isTrustedBaseURL(_ url: String) -> Bool {
        let normalized = url.hasSuffix("/") ? url : url + "/"
        return trustedOrigins.contains { normalized.hasPrefix($0) }
    }

    private static func sha256Hex(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    private static func fileMatches(_ fileURL: URL, size: Int, sha256: String) -> Bool {
        guard let attrs = try? FileManager.default.attributesOfItem(atPath: fileURL.path),
              let actualSize = attrs[.size] as? NSNumber,
              actualSize.intValue == size,
              let data = try? Data(contentsOf: fileURL, options: .mappedIfSafe) else {
            return false
        }
        return sha256Hex(data) == sha256
    }

    private static func builtInCandidate(
        for path: String,
        publicDir: URL?,
        bootstrapDir: URL?
    ) -> URL? {
        if path.hasPrefix("bootstrap/") {
            let name = String(path.dropFirst("bootstrap/".count))
            return bootstrapDir?.appendingPathComponent(name)
        }
        return publicDir?.appendingPathComponent(path)
    }

    private static func directoryMatchesAllFiles(
        publicDir: URL,
        bootstrapDir: URL?,
        files: [OtaManifestFile]
    ) -> Bool {
        if let idx = files.first(where: { $0.path == "index.html" }) {
            if !fileMatches(publicDir.appendingPathComponent("index.html"), size: idx.size, sha256: idx.sha256) {
                return false
            }
        }
        for f in files {
            guard let candidate = builtInCandidate(for: f.path, publicDir: publicDir, bootstrapDir: bootstrapDir),
                  fileMatches(candidate, size: f.size, sha256: f.sha256) else {
                return false
            }
        }
        return true
    }

    private static func tryReuseLocalFile(
        _ f: OtaManifestFile,
        activeDir: URL?,
        builtInPublicDir: URL?,
        builtInBootstrapDir: URL?,
        stageDir: URL
    ) throws -> Bool {
        let target = stageDir.appendingPathComponent(f.path)
        try FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)

        if let activeDir {
            let candidate = activeDir.appendingPathComponent(f.path)
            if fileMatches(candidate, size: f.size, sha256: f.sha256) {
                try FileManager.default.copyItem(at: candidate, to: target)
                return true
            }
        }
        if let candidate = builtInCandidate(for: f.path, publicDir: builtInPublicDir, bootstrapDir: builtInBootstrapDir),
           fileMatches(candidate, size: f.size, sha256: f.sha256) {
            try FileManager.default.copyItem(at: candidate, to: target)
            return true
        }
        return false
    }

    private static func downloadFile(
        _ f: OtaManifestFile,
        baseStr: String,
        stageDir: URL,
        downloader: OtaBatchDownloader,
        tracker: OtaDownloadProgressTracker
    ) async throws {
        let target = stageDir.appendingPathComponent(f.path)
        try FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)

        guard let encodedPath = f.path.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed),
              let url = URL(string: "\(baseStr)/files/\(encodedPath)?v=\(String(f.sha256.prefix(12)))") else {
            throw URLError(.badURL)
        }
        var reportedForFile = 0
        let data = try await downloader.fetch(url: url) { chunkBytes in
            let remaining = max(0, f.size - reportedForFile)
            let delta = min(chunkBytes, remaining)
            if delta > 0 {
                reportedForFile += delta
                tracker.addBytes(delta)
            }
        }
        guard data.count == f.size, sha256Hex(data) == f.sha256 else {
            throw CocoaError(.fileReadCorruptFile)
        }
        try data.write(to: target, options: .atomic)
        let leftover = max(0, f.size - reportedForFile)
        tracker.markFileDone(remainingBytes: leftover)
    }

    public static func verifySignature(manifest: OtaManifest, publicKeySpkiB64: String) -> Bool {
        guard let pubData = Data(base64Encoded: publicKeySpkiB64),
              let sigData = Data(base64Encoded: manifest.signature),
              let pubKey = try? P256.Signing.PublicKey(derRepresentation: pubData),
              let sig = try? P256.Signing.ECDSASignature(derRepresentation: sigData) else {
            return false
        }
        let sorted = manifest.files.sorted { a, b in
            a.path.utf8.lexicographicallyPrecedes(b.path.utf8)
        }
        var lines: [String] = [
            "vlx-mobile-ota-v1",
            "bundleVersion=\(manifest.bundleVersion)",
            "minNativeVersion=\(manifest.minNativeVersion)",
            "files=\(sorted.count)",
        ]
        lines.reserveCapacity(4 + sorted.count)
        for f in sorted {
            lines.append("\(f.path)\t\(f.size)\t\(f.sha256)")
        }
        let canonical = lines.joined(separator: "\n")
        return pubKey.isValidSignature(sig, for: Data(canonical.utf8))
    }

    public static func isSafeVersion(_ v: String) -> Bool {
        guard !v.isEmpty, v.count <= 64 else { return false }
        return v.unicodeScalars.allSatisfy { scalar in
            CharacterSet.alphanumerics.contains(scalar) || "._+-".unicodeScalars.contains(scalar)
        }
    }

    public static func isSafeRelativePath(_ raw: String) -> Bool {
        if raw.isEmpty || raw.hasPrefix("/") || raw.contains("\\") || raw.contains("\0") {
            return false
        }
        let parts = raw.split(separator: "/", omittingEmptySubsequences: false)
        for p in parts {
            if p.isEmpty || p == "." || p == ".." || p.hasPrefix(".") {
                return false
            }
        }
        return true
    }

    public static func compareVersions(_ lhs: String, _ rhs: String) -> Int {
        let a = parseVersionParts(lhs)
        let b = parseVersionParts(rhs)
        let count = max(a.count, b.count)
        for i in 0..<count {
            let av = i < a.count ? a[i] : 0
            let bv = i < b.count ? b[i] : 0
            if av != bv { return av > bv ? 1 : -1 }
        }
        return 0
    }

    public static func isVersionCompatible(native: String, minRequired: String) -> Bool {
        compareVersions(native, minRequired) >= 0
    }

    public static func normalizeThreePartVersion(_ raw: String) -> String {
        let parts = parseVersionParts(raw)
        let major = parts.count > 0 ? parts[0] : 0
        let minor = parts.count > 1 ? parts[1] : 1
        let patch = parts.count > 2 ? parts[2] : 0
        return "\(major).\(minor).\(patch)"
    }

    private static func parseVersionParts(_ raw: String) -> [Int] {
        let core = raw.split(separator: "-").first.map(String.init) ?? raw
        return core.split(separator: ".").map { Int($0) ?? 0 }
    }
}
