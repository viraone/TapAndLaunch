// sitecheck URL OUT.jpg TEXT [TEXT ...]
//
// Opens a page the way an iPhone visitor would (Safari's engine, no cache, no cookies), waits until every TEXT is
// visible, and saves a screenshot. Exit 0: every TEXT is showing. Exit 2: the page loaded but a TEXT never showed.
// Exit 1: the page could not be checked. The URL is never printed (a preview address carries a key).
import AppKit
import Foundation
import WebKit

let args = CommandLine.arguments
guard args.count >= 4, let url = URL(string: args[1]) else {
    FileHandle.standardError.write("Usage: sitecheck URL OUT.jpg TEXT [TEXT ...]\n".data(using: .utf8)!)
    exit(1)
}
let outPath = args[2]
let texts = Array(args[3...])
let textsJSON = String(data: try! JSONSerialization.data(withJSONObject: texts), encoding: .utf8)!

/// How long the words get to appear after the page's first load, checked once a second.
let maxPolls = 15

// Looks for the words, and for a page that is still filling itself in (a spinner). Lowercase, because CSS may
// upper-case a heading. Scrolls the first match into the middle so the screenshot shows it.
let script = """
(() => {
  const texts = \(textsJSON);
  const norm = s => (s || "").replace(/\\s+/g, " ").trim().toLowerCase();
  const page = norm(document.body.innerText);
  const found = texts.every(t => page.includes(norm(t)));
  const busy = !!document.querySelector(".animate-spin");
  const want = norm(texts[0]);
  let target = null;
  for (const el of document.body.querySelectorAll("*")) {
    if (norm(el.innerText).includes(want) && ![...el.children].some(c => norm(c.innerText).includes(want))) target = el;
  }
  if (target) target.scrollIntoView({ block: "center" });
  return { found, busy };
})()
"""

final class Checker: NSObject, WKNavigationDelegate {
    let webView: WKWebView
    var started = false
    var polls = 0

    init(webView: WKWebView) { self.webView = webView }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if started { return }
        started = true
        after(1) { self.poll() }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { exit(1) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { exit(1) }

    func after(_ seconds: Double, _ work: @escaping () -> Void) {
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: work)
    }

    func poll() {
        polls += 1
        webView.evaluateJavaScript(script) { result, error in
            // A script that could not run is "could not check" (1), never "the words are missing" (2).
            guard error == nil, let state = result as? [String: Any], let found = state["found"] as? Bool else { exit(1) }
            let busy = state["busy"] as? Bool ?? false
            if (found && !busy) || self.polls >= maxPolls {
                self.after(1) { self.snapshot(found: found) }
            } else {
                self.after(1) { self.poll() }
            }
        }
    }

    func snapshot(found: Bool) {
        webView.takeSnapshot(with: nil) { image, _ in
            guard let tiff = image?.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                  let jpeg = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.6]),
                  (try? jpeg.write(to: URL(fileURLWithPath: outPath))) != nil
            else { exit(1) }
            print(found ? "found" : "missing")
            exit(found ? 0 : 2)
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)

let configuration = WKWebViewConfiguration()
configuration.websiteDataStore = .nonPersistent()
// The window is never on screen, and Safari then stops animation frames. A page that streams in its content waits
// for one before showing it, so it would sit on its spinner for ever. Timers still run, so frames are made from one.
configuration.userContentController.addUserScript(WKUserScript(
    source: "window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 16);"
        + "window.cancelAnimationFrame = id => clearTimeout(id);",
    injectionTime: .atDocumentStart, forMainFrameOnly: true))
let webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 390, height: 844), configuration: configuration)
webView.customUserAgent =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"

let window = NSWindow(contentRect: NSRect(x: -10000, y: -10000, width: 390, height: 844),
                      styleMask: .borderless, backing: .buffered, defer: false)
window.contentView?.addSubview(webView)
window.orderBack(nil)

let checker = Checker(webView: webView)
webView.navigationDelegate = checker
webView.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalAndRemoteCacheData))

DispatchQueue.main.asyncAfter(deadline: .now() + 45) { exit(1) }
app.run()
