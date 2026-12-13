// AppKit drives WKWebView's actual text input client. No system input source changes are required.
import AppKit
import WebKit

@MainActor final class Runner: NSObject, WKNavigationDelegate {
    let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 640, height: 300))
    let window = NSWindow(contentRect: NSRect(x: -3000, y: 120, width: 640, height: 300),
                          styleMask: [.titled], backing: .buffered, defer: false)

    func start() {
        // This probe calls NSTextInputClient directly. A real keystroke makes the run inconclusive.
        NSEvent.addLocalMonitorForEvents(matching: .keyDown) { _ in
            print("Test interrupted by keyboard input. Rerun while the keyboard is idle.")
            exit(2)
        }
        NSApp.activate(ignoringOtherApps: true)
        window.contentView = web
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(web)
        web.navigationDelegate = self
        let url = URL(fileURLWithPath: CommandLine.arguments[1])
        web.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        DispatchQueue.main.asyncAfter(deadline: .now() + 40) { print("WebKit test timed out"); exit(1) }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task {
            do { try await verify(); exit(0) }
            catch { print(error); exit(1) }
        }
    }

    func check(_ condition: Bool, _ message: String) throws {
        if !condition { throw NSError(domain: "MarkdownComposer", code: 1, userInfo: [NSLocalizedDescriptionKey: message]) }
    }

    func snapshot() async throws -> [String: Any] {
        let result = try await web.callAsyncJavaScript(
            "await new Promise(requestAnimationFrame); return window.snapshot()",
            arguments: [:], in: nil, contentWorld: .page)
        return result as! [String: Any]
    }

    func verify() async throws {
        _ = try await web.callAsyncJavaScript("while (!window.prepare) await new Promise(requestAnimationFrame)",
                                              arguments: [:], in: nil, contentWorld: .page)
        let cases = [
            ("Chinese", "", 0, 0, ["zh", "zhong", "中"], "中文"),
            ("Japanese list", "- 項目", 4, 4, ["に", "にほん", "日本"], "日本語"),
            ("Korean blank code line", "```\n\n```", 4, 4, ["ㅎ", "하", "한"], "한글"),
            ("Replace selection", "old text", 0, 3, ["か", "かな"], "仮名"),
            ("After bold", "**粗體** ", 7, 7, ["p", "pin"], "拼音"),
            ("Inside bold", "**本文**", 3, 3, ["も", "もじ"], "文字"),
            ("Inside code span", "`正文`", 2, 2, ["w", "wen"], "文"),
            ("Inside link", "[本文](url)", 2, 2, ["も", "もじ"], "文字"),
            ("Cancel", "앞뒤", 1, 1, ["ㅈ", "자"], ""),
        ]
        let current = NSRange(location: NSNotFound, length: 0)
        for marked in [false, true] {
            let prefix = marked ? "``" : ""
            _ = try await web.callAsyncJavaScript("window.prepare(doc, doc.length, doc.length)",
                arguments: ["doc": prefix], in: nil, contentWorld: .page)
            guard let client = window.firstResponder as? NSTextInputClient else {
                throw NSError(domain: "Missing WKWebView text input client", code: 1)
            }
            if marked {
                client.setMarkedText("`", selectedRange: NSRange(location: 1, length: 0), replacementRange: current)
                let state = try await snapshot()
                try check(state["text"] as? String == "```" && state["composing"] as? Bool == true,
                          "Fence preedit: \(state)")
            }
            for _ in prefix.count..<3 {
                client.insertText("`", replacementRange: current)
                _ = try await snapshot()
            }
            let state = try await snapshot()
            try check(state["text"] as? String == "```\n\n```" && state["from"] as? Int == 4
                      && state["to"] as? Int == 4 && state["composing"] as? Bool == false,
                      "Fence after \(marked ? "marked" : "direct") input: \(state)")
            print("PASS fence after \(marked ? "marked" : "direct") input")
        }
        for (label, doc, from, to, updates, final) in cases {
            _ = try await web.callAsyncJavaScript("window.prepare(doc, from, to)",
                arguments: ["doc": doc, "from": from, "to": to], in: nil, contentWorld: .page)
            guard let client = window.firstResponder as? NSTextInputClient else {
                throw NSError(domain: "Missing WKWebView text input client", code: 1)
            }
            let prefix = (doc as NSString).substring(to: from), suffix = (doc as NSString).substring(from: to)
            for marked in updates {
                client.setMarkedText(marked, selectedRange: NSRange(location: marked.utf16.count, length: 0),
                                     replacementRange: current)
                let state = try await snapshot()
                try check(state["text"] as? String == prefix + marked + suffix && state["composing"] as? Bool == true
                          && state["hasGeometry"] as? Bool == true, "\(label) preedit \(marked): \(state)")
            }
            client.insertText(final, replacementRange: current)
            let state = try await snapshot(), caret = from + final.utf16.count
            let events = state["events"] as? [String] ?? []
            try check(state["text"] as? String == prefix + final + suffix && state["from"] as? Int == caret
                      && state["to"] as? Int == caret && state["composing"] as? Bool == false
                      && state["focused"] as? Bool == true, "\(label) commit: \(state)")
            try check(events.filter { $0 == "compositionstart" }.count == 1
                      && events.contains("compositionupdate") && events.last == "compositionend", "\(label): \(events)")
            print("PASS \(label)")
        }
    }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    let runner = Runner()
    runner.start()
    app.run()
}
