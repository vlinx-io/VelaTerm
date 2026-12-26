import Foundation

/// Pure URL and connection-identity routing helpers for notification taps and reconnect reloads.
enum NotificationSessionRouting {
    private static let transientSessionKeys: Set<String> = ["session", "sessionView", "mobilePanel"]

    static func withSession(_ url: URL, session: String?) -> URL {
        guard var parts = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return url }
        var query = (parts.queryItems ?? []).filter { !transientSessionKeys.contains($0.name) }
        if let session, !session.isEmpty, session.utf8.count <= 256 {
            query.append(URLQueryItem(name: "session", value: session))
        }
        parts.queryItems = query.isEmpty ? nil : query
        return parts.url ?? url
    }

    static func resolveLoadURL(
        _ url: URL,
        previousURL: URL?,
        preserveCurrentPath: Bool,
        pendingNotificationSession: String?
    ) -> URL {
        var resolved = url
        if preserveCurrentPath,
           let previousURL,
           previousURL.scheme == url.scheme,
           previousURL.host == url.host,
           var restored = URLComponents(url: url, resolvingAgainstBaseURL: false),
           let previous = URLComponents(url: previousURL, resolvingAgainstBaseURL: false) {
            restored.percentEncodedPath = previous.percentEncodedPath
            restored.percentEncodedQuery = previous.percentEncodedQuery
            restored.percentEncodedFragment = previous.percentEncodedFragment
            resolved = restored.url ?? url
        }
        if let pendingNotificationSession {
            resolved = withSession(resolved, session: pendingNotificationSession)
        }
        return resolved
    }

    static func accountNotificationId(for webURL: URL?) -> String? {
        guard let url = webURL,
              let host = url.host,
              host == "velaterm.com" || host == "velaterm.cn",
              url.scheme == "https" else { return nil }
        let parts = url.pathComponents
        guard parts.count >= 3, parts[1] == "r", UUID(uuidString: parts[2]) != nil else { return nil }
        return "account_" + parts[2].lowercased()
    }

    static func activeSessionId(for webURL: URL?) -> String? {
        guard let url = webURL,
              let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
              let value = items.first(where: { $0.name == "session" })?.value,
              !value.isEmpty else { return nil }
        return value
    }

    static func matchesConnection(targetId: String, activeId: String?, webURL: URL?) -> Bool {
        guard let activeId, !targetId.isEmpty else { return false }
        if activeId == "account" {
            guard let current = accountNotificationId(for: webURL) else { return false }
            return current.caseInsensitiveCompare(targetId) == .orderedSame
        }
        return activeId == targetId
    }
}
