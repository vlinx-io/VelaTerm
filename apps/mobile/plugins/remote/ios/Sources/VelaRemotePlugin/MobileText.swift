import Foundation

/// Display strings are generated from the web dictionaries during mobile resource synchronization.
/// When an active verified OTA bundle includes `bootstrap/native-text.json`, it takes precedence.
enum MobileText {
    private static let lock = NSLock()
    private static var cachedDictionaries: [String: [String: String]]?

    private static func loadDictionaries() -> [String: [String: String]] {
        let candidateURL = OtaBundleManager.shared.activeBootstrapFileURL(named: "native-text.json")
            ?? Bundle.module.url(forResource: "native-text", withExtension: "json", subdirectory: "Bootstrap")
        guard let url = candidateURL,
              let data = try? Data(contentsOf: url),
              let value = try? JSONSerialization.jsonObject(with: data) as? [String: [String: String]] else {
            return [:]
        }
        return value
    }

    static func reload() {
        lock.lock()
        cachedDictionaries = nil
        lock.unlock()
    }

    private static func dictionaries() -> [String: [String: String]] {
        lock.lock()
        defer { lock.unlock() }
        if let cached = cachedDictionaries { return cached }
        let loaded = loadDictionaries()
        cachedDictionaries = loaded
        return loaded
    }

    /// Resolves `key` for the device language; `{name}` placeholders are replaced with `values["name"]`.
    static func get(_ key: String, _ values: [String: String] = [:]) -> String {
        values.reduce(lookup(key)) { $0.replacingOccurrences(of: "{\($1.key)}", with: $1.value) }
    }

    private static func lookup(_ key: String) -> String {
        let dicts = dictionaries()
        for preferred in Locale.preferredLanguages {
            let language = preferred.lowercased()
            let locale: String
            if language.hasPrefix("zh") {
                locale = language.contains("hant") || language.contains("tw") || language.contains("hk") || language.contains("mo") ? "zh-TW" : "zh-CN"
            } else if language.hasPrefix("pt") {
                locale = "pt-BR"
            } else {
                locale = String(language.split(separator: "-").first ?? "en")
            }
            if let text = dicts[locale]?[key] { return text }
        }
        return dicts["en"]?[key] ?? key
    }
}
