import Cocoa
import WebKit

// MARK: - App Delegate

class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var webView: WKWebView!
    var serverProcess: Process?
    var loadingView: NSView?
    var pollTimer: Timer?
    let port: Int = 3099
    var isQuitting = false

    // MARK: - Lifecycle

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Single-instance check
        let myBundleId = Bundle.main.bundleIdentifier ?? "com.clearmark.app"
        let running = NSRunningApplication.runningApplications(withBundleIdentifier: myBundleId)
        if running.count > 1 {
            // Another instance is already running, activate it and quit
            for app in running where app != NSRunningApplication.current {
                app.activate()
            }
            NSApp.terminate(nil)
            return
        }

        // Find Node.js
        guard let nodePath = findNode() else {
            let alert = NSAlert()
            alert.messageText = "Node.js Not Found"
            alert.informativeText = "ClearMark requires Node.js to run.\nPlease install it from https://nodejs.org"
            alert.alertStyle = .critical
            alert.addButton(withTitle: "Quit")
            alert.runModal()
            NSApp.terminate(nil)
            return
        }

        setupMainMenu()
        setupWindow()
        showLoading()

        // Check if port is already serving ClearMark
        checkExistingServer { [weak self] isRunning in
            guard let self = self else { return }
            if isRunning {
                // Reuse existing server
                self.hideLoading()
                self.loadApp()
            } else {
                self.startServer(nodePath: nodePath)
                self.pollForServer()
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        isQuitting = true
        stopServer()
    }

    // MARK: - Node.js Discovery

    func findNode() -> String? {
        let candidates = [
            "/opt/homebrew/bin/node",
            "/usr/local/bin/node",
            "/usr/bin/node"
        ]

        for path in candidates {
            if FileManager.default.isExecutableFile(atPath: path) {
                return path
            }
        }

        // Fallback: use which
        let which = Process()
        let pipe = Pipe()
        which.executableURL = URL(fileURLWithPath: "/usr/bin/which")
        which.arguments = ["node"]
        which.standardOutput = pipe
        which.standardError = FileHandle.nullDevice
        do {
            try which.run()
            which.waitUntilExit()
            let data = pipe.fileHandleForReading.readDataToEndOfFile()
            let result = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            if !result.isEmpty && FileManager.default.isExecutableFile(atPath: result) {
                return result
            }
        } catch {}

        return nil
    }

    // MARK: - Window Setup

    func setupWindow() {
        let frame = NSRect(x: 0, y: 0, width: 1200, height: 800)

        window = NSWindow(
            contentRect: frame,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )

        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.title = "ClearMark"
        window.backgroundColor = NSColor(red: 0.04, green: 0.04, blue: 0.04, alpha: 1.0)
        window.minSize = NSSize(width: 800, height: 500)
        window.setFrameAutosaveName("ClearMarkMainWindow")
        window.isReleasedWhenClosed = false

        // Center on first launch (autosave will override on subsequent launches)
        if !window.setFrameUsingName("ClearMarkMainWindow") {
            window.center()
        }

        // WKWebView setup
        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")

        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.allowsMagnification = true
        webView.translatesAutoresizingMaskIntoConstraints = false

        // Set WKWebView background to match app
        webView.setValue(false, forKey: "drawsBackground")

        window.contentView = NSView(frame: frame)
        window.contentView!.addSubview(webView)

        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: window.contentView!.topAnchor),
            webView.bottomAnchor.constraint(equalTo: window.contentView!.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: window.contentView!.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: window.contentView!.trailingAnchor),
        ])

        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    // MARK: - Loading View

    func showLoading() {
        let container = NSView(frame: window.contentView!.bounds)
        container.autoresizingMask = [.width, .height]
        container.wantsLayer = true
        container.layer?.backgroundColor = NSColor(red: 0.04, green: 0.04, blue: 0.04, alpha: 1.0).cgColor

        let spinner = NSProgressIndicator(frame: NSRect(x: 0, y: 0, width: 32, height: 32))
        spinner.style = .spinning
        spinner.controlSize = .regular
        spinner.isIndeterminate = true
        spinner.startAnimation(nil)
        spinner.translatesAutoresizingMaskIntoConstraints = false

        let label = NSTextField(labelWithString: "Starting ClearMark...")
        label.font = NSFont.systemFont(ofSize: 13, weight: .medium)
        label.textColor = NSColor(white: 0.6, alpha: 1.0)
        label.alignment = .center
        label.translatesAutoresizingMaskIntoConstraints = false

        let stack = NSStackView(views: [spinner, label])
        stack.orientation = .vertical
        stack.spacing = 12
        stack.alignment = .centerX
        stack.translatesAutoresizingMaskIntoConstraints = false

        container.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: container.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: container.centerYAnchor),
        ])

        window.contentView!.addSubview(container)
        loadingView = container
    }

    func hideLoading() {
        loadingView?.removeFromSuperview()
        loadingView = nil
    }

    func showError(_ message: String) {
        if let label = loadingView?.subviews.first?.subviews.last as? NSTextField {
            label.stringValue = message
            label.textColor = NSColor(red: 0.94, green: 0.27, blue: 0.27, alpha: 1.0)
        }
    }

    // MARK: - Server Management

    func ensureDataDirectory() -> String {
        let dataDir = NSString("~/Library/Application Support/ClearMark").expandingTildeInPath
        try? FileManager.default.createDirectory(atPath: dataDir, withIntermediateDirectories: true)
        return dataDir
    }

    func startServer(nodePath: String) {
        let dataDir = ensureDataDirectory()
        let logPath = (dataDir as NSString).appendingPathComponent("clearmark.log")
        let dbPath = (dataDir as NSString).appendingPathComponent("clearmark.db")

        // Find server directory
        guard let resourceURL = Bundle.main.resourceURL else {
            showError("Failed to locate app resources")
            return
        }
        let serverDir = resourceURL.appendingPathComponent("server")

        guard FileManager.default.fileExists(atPath: serverDir.appendingPathComponent("server.js").path) else {
            showError("Server files not found in bundle")
            return
        }

        // Create or truncate log file
        FileManager.default.createFile(atPath: logPath, contents: nil)
        guard let logHandle = FileHandle(forWritingAtPath: logPath) else {
            showError("Cannot create log file")
            return
        }

        let process = Process()
        process.executableURL = URL(fileURLWithPath: nodePath)
        process.arguments = ["server.js"]
        process.currentDirectoryURL = serverDir

        var env = ProcessInfo.processInfo.environment
        env["PORT"] = String(port)
        env["HOSTNAME"] = "127.0.0.1"
        env["DATABASE_PATH"] = dbPath
        env["NODE_ENV"] = "production"
        process.environment = env

        process.standardOutput = logHandle
        process.standardError = logHandle

        process.terminationHandler = { [weak self] proc in
            DispatchQueue.main.async {
                guard let self = self, !self.isQuitting else { return }
                let alert = NSAlert()
                alert.messageText = "Server Stopped"
                alert.informativeText = "The ClearMark server stopped unexpectedly.\nCheck logs at ~/Library/Application Support/ClearMark/clearmark.log"
                alert.alertStyle = .critical
                alert.addButton(withTitle: "Quit")
                alert.addButton(withTitle: "View Log")
                let response = alert.runModal()
                if response == .alertSecondButtonReturn {
                    NSWorkspace.shared.open(URL(fileURLWithPath: logPath))
                }
                NSApp.terminate(nil)
            }
        }

        do {
            try process.run()
            serverProcess = process

            // Write PID file
            let pidPath = (dataDir as NSString).appendingPathComponent("clearmark.pid")
            try? String(process.processIdentifier).write(toFile: pidPath, atomically: true, encoding: .utf8)
        } catch {
            showError("Failed to start server: \(error.localizedDescription)")
        }
    }

    func stopServer() {
        pollTimer?.invalidate()
        pollTimer = nil

        guard let process = serverProcess, process.isRunning else { return }

        process.terminate()

        // Give it a moment to shut down gracefully
        DispatchQueue.global().async {
            usleep(500_000) // 0.5s
            if process.isRunning {
                process.interrupt()
            }
        }

        // Clean up PID file
        let dataDir = NSString("~/Library/Application Support/ClearMark").expandingTildeInPath
        let pidPath = (dataDir as NSString).appendingPathComponent("clearmark.pid")
        try? FileManager.default.removeItem(atPath: pidPath)

        serverProcess = nil
    }

    // MARK: - Server Polling

    func checkExistingServer(completion: @escaping (Bool) -> Void) {
        let url = URL(string: "http://127.0.0.1:\(port)/api/settings")!
        let task = URLSession.shared.dataTask(with: url) { data, response, error in
            DispatchQueue.main.async {
                if let httpResponse = response as? HTTPURLResponse, httpResponse.statusCode == 200 {
                    completion(true)
                } else {
                    completion(false)
                }
            }
        }
        task.resume()
    }

    func pollForServer() {
        var attempts = 0
        let maxAttempts = 40 // 20 seconds at 0.5s intervals

        pollTimer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] timer in
            guard let self = self else { timer.invalidate(); return }

            attempts += 1

            let url = URL(string: "http://127.0.0.1:\(self.port)")!
            let task = URLSession.shared.dataTask(with: url) { _, response, _ in
                DispatchQueue.main.async {
                    if let httpResponse = response as? HTTPURLResponse, httpResponse.statusCode == 200 {
                        timer.invalidate()
                        self.pollTimer = nil
                        self.hideLoading()
                        self.loadApp()
                    } else if attempts >= maxAttempts {
                        timer.invalidate()
                        self.pollTimer = nil
                        self.showError("Server failed to start. Check logs for details.")
                    }
                }
            }
            task.resume()
        }
    }

    func loadApp() {
        let url = URL(string: "http://127.0.0.1:\(port)")!
        webView.load(URLRequest(url: url))
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // Inject native-mac class for CSS adjustments
        let js = "document.documentElement.classList.add('native-mac');"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = navigationAction.request.url {
            // Allow local requests
            if url.host == "127.0.0.1" || url.host == "localhost" || url.scheme == "about" {
                decisionHandler(.allow)
                return
            }
            // Open external links in system browser
            if url.scheme == "http" || url.scheme == "https" {
                NSWorkspace.shared.open(url)
                decisionHandler(.cancel)
                return
            }
        }
        decisionHandler(.allow)
    }

    // MARK: - Menu Bar

    func setupMainMenu() {
        let mainMenu = NSMenu()

        // App menu
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About ClearMark", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide ClearMark", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = appMenu.addItem(withTitle: "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Quit ClearMark", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let appMenuItem = NSMenuItem()
        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)

        // File menu
        let fileMenu = NSMenu(title: "File")
        let newDocItem = fileMenu.addItem(withTitle: "New Document", action: #selector(newDocument(_:)), keyEquivalent: "n")
        newDocItem.target = self
        fileMenu.addItem(.separator())
        let exportMdItem = fileMenu.addItem(withTitle: "Export as Markdown", action: #selector(exportMarkdown(_:)), keyEquivalent: "e")
        exportMdItem.target = self
        let exportPdfItem = fileMenu.addItem(withTitle: "Export as PDF", action: #selector(exportPDF(_:)), keyEquivalent: "e")
        exportPdfItem.keyEquivalentModifierMask = [.command, .shift]
        exportPdfItem.target = self
        fileMenu.addItem(.separator())
        fileMenu.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")

        let fileMenuItem = NSMenuItem()
        fileMenuItem.submenu = fileMenu
        mainMenu.addItem(fileMenuItem)

        // Edit menu
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redoItem = editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "z")
        redoItem.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

        let editMenuItem = NSMenuItem()
        editMenuItem.submenu = editMenu
        mainMenu.addItem(editMenuItem)

        // View menu
        let viewMenu = NSMenu(title: "View")
        let toggleSidebarItem = viewMenu.addItem(withTitle: "Toggle Sidebar", action: #selector(toggleSidebar(_:)), keyEquivalent: "s")
        toggleSidebarItem.keyEquivalentModifierMask = [.command, .shift]
        toggleSidebarItem.target = self
        viewMenu.addItem(.separator())
        let actualSizeItem = viewMenu.addItem(withTitle: "Actual Size", action: #selector(resetZoom(_:)), keyEquivalent: "0")
        actualSizeItem.target = self
        let zoomInItem = viewMenu.addItem(withTitle: "Zoom In", action: #selector(zoomIn(_:)), keyEquivalent: "=")
        zoomInItem.target = self
        let zoomOutItem = viewMenu.addItem(withTitle: "Zoom Out", action: #selector(zoomOut(_:)), keyEquivalent: "-")
        zoomOutItem.target = self
        viewMenu.addItem(.separator())
        let fullScreenItem = viewMenu.addItem(withTitle: "Toggle Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fullScreenItem.keyEquivalentModifierMask = [.command, .control]

        let viewMenuItem = NSMenuItem()
        viewMenuItem.submenu = viewMenu
        mainMenu.addItem(viewMenuItem)

        // Window menu
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowMenu.addItem(.separator())
        windowMenu.addItem(withTitle: "Bring All to Front", action: #selector(NSApplication.arrangeInFront(_:)), keyEquivalent: "")

        let windowMenuItem = NSMenuItem()
        windowMenuItem.submenu = windowMenu
        mainMenu.addItem(windowMenuItem)

        // Help menu
        let helpMenu = NSMenu(title: "Help")
        let helpItem = helpMenu.addItem(withTitle: "ClearMark Help", action: #selector(showHelp(_:)), keyEquivalent: "")
        helpItem.target = self

        let helpMenuItem = NSMenuItem()
        helpMenuItem.submenu = helpMenu
        mainMenu.addItem(helpMenuItem)

        NSApp.mainMenu = mainMenu
        NSApp.windowsMenu = windowMenu
        NSApp.helpMenu = helpMenu
    }

    // MARK: - Menu Actions

    /// Dispatch a menu action to the frontend via CustomEvent
    func dispatchMenuAction(_ action: String) {
        let js = "window.dispatchEvent(new CustomEvent('menu-action', { detail: { action: '\(action)' } }));"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    @objc func newDocument(_ sender: Any?) {
        dispatchMenuAction("new-document")
    }

    @objc func exportMarkdown(_ sender: Any?) {
        dispatchMenuAction("export-markdown")
    }

    @objc func exportPDF(_ sender: Any?) {
        dispatchMenuAction("export-pdf")
    }

    @objc func toggleSidebar(_ sender: Any?) {
        dispatchMenuAction("toggle-sidebar")
    }

    @objc func showHelp(_ sender: Any?) {
        dispatchMenuAction("show-help")
    }

    @objc func resetZoom(_ sender: Any?) {
        webView.magnification = 1.0
    }

    @objc func zoomIn(_ sender: Any?) {
        webView.magnification = min(webView.magnification + 0.1, 3.0)
    }

    @objc func zoomOut(_ sender: Any?) {
        webView.magnification = max(webView.magnification - 0.1, 0.5)
    }
}

// MARK: - Entry Point

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
