import Foundation

final class NoRedirects: NSObject, URLSessionTaskDelegate {
  func urlSession(
    _ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void
  ) {
    completionHandler(nil)
  }
}

@MainActor
final class WorkbenchService {
  enum Status {
    case connecting
    case ready
    case problem(String)
  }
  private enum Probe { case found, closed, occupied, unavailable }
  private let session: URLSession
  private(set) var process: Process?
  private(set) var address: URL
  let root: URL
  let isBundled: Bool
  var statusChanged: ((Status) -> Void)?
  var ownsServer: Bool { process?.isRunning == true }
  private var timer: Timer?
  private var checking = false
  private var booting = false
  private var quitting = false
  private var failedPolls = 0
  private var began = Date.distantPast
  private var quitCompletion: (() -> Void)?
  private var attempts = 0
  private var nextBoot = Date.distantPast
  private var previousBootFailed = false

  init() {
    let bundled = Bundle.main.resourceURL?.appendingPathComponent("workbench", isDirectory: true)
    let hasBundled =
      bundled.map {
        FileManager.default.isReadableFile(atPath: $0.appendingPathComponent("start.sh").path)
          && FileManager.default.isReadableFile(
            atPath: $0.appendingPathComponent("web/dist/index.html").path)
      } ?? false
    if hasBundled, let bundled {
      root = bundled
      isBundled = true
    } else {
      let configured = Bundle.main.object(forInfoDictionaryKey: "ResearchDirectory") as? String ?? ""
      if !configured.isEmpty {
        root = URL(fileURLWithPath: configured, isDirectory: true)
      } else {
        root = URL(fileURLWithPath: NSHomeDirectory(), isDirectory: true)
          .appendingPathComponent(".continuous-yanxu", isDirectory: true)
      }
      isBundled = false
    }
    #if LAUNCHER_TEST
      let port = ProcessInfo.processInfo.environment["TEST_PORT"] ?? "18765"
    #else
      let port = "8765"
    #endif
    address = URL(string: "http://127.0.0.1:\(port)/")!
    let config = URLSessionConfiguration.ephemeral
    config.connectionProxyDictionary = [:]
    config.urlCache = nil
    config.httpShouldSetCookies = false
    config.timeoutIntervalForRequest = 1.8
    config.timeoutIntervalForResource = 2.4
    config.requestCachePolicy = .reloadIgnoringLocalCacheData
    session = URLSession(configuration: config, delegate: NoRedirects(), delegateQueue: nil)
  }

  func connect() {
    guard !quitting else { return }
    timer?.invalidate()
    attempts = 0
    failedPolls = 0
    nextBoot = .distantPast
    previousBootFailed = false
    began = Date()
    booting = true
    statusChanged?(.connecting)
    poll()
  }

  private func schedule(after interval: TimeInterval) {
    timer?.invalidate()
    guard !quitting else { return }
    timer = Timer.scheduledTimer(withTimeInterval: interval, repeats: false) { [weak self] _ in
      Task { @MainActor in self?.poll() }
    }
  }

  private func probe() async -> Probe {
    do {
      let (data, raw) = try await session.data(from: address)
      guard let response = raw as? HTTPURLResponse, response.statusCode == 200,
        response.url == address, response.mimeType == "text/html",
        data.count <= 100000,
        String(decoding: data, as: UTF8.self).contains(
          "name=\"application-name\" content=\"auto-research-local\"")
      else { return .occupied }
      return .found
    } catch let error as URLError where error.code == .cannotConnectToHost {
      return .closed
    } catch { return .unavailable }
  }

  private func poll() {
    guard !checking, !quitting else { return }
    checking = true
    Task {
      let result = await probe()
      checking = false
      if quitting { return }
      switch result {
      case .found:
        failedPolls = 0
        previousBootFailed = false
        if booting {
          booting = false
          statusChanged?(.ready)
        }
        schedule(after: 5)
      case .occupied:
        fail("端口 \(address.port!) 已被其他服务占用。请关闭占用该端口的程序，再点重试。")
      case .closed, .unavailable:
        failedPolls += 1
        if !booting {
          if failedPolls < 2 {
            schedule(after: 0.8)
            return
          }
          began = Date()
          booting = true
          attempts = 0
          statusChanged?(.connecting)
        }
        let bootLimit: TimeInterval = isBundled ? 150 : 40
        if Date().timeIntervalSince(began) > bootLimit {
          fail("本地服务暂时没有响应。请检查项目目录与 Python 3.11+ 环境，再点重试。")
          return
        }
        if case .closed = result, !ownsServer, Date() >= nextBoot {
          if attempts >= 2 || previousBootFailed {
            fail("服务未能启动。请检查项目目录的访问权限、Python 3.12 和 Git 是否可用。")
            return
          }
          launch()
          return
        }
        schedule(after: 0.5)
      }
    }
  }

  private func fail(_ detail: String) {
    timer?.invalidate()
    statusChanged?(.problem(detail))
  }

  private func launch() {
    let entry = root.appendingPathComponent("start.sh")
    guard FileManager.default.isReadableFile(atPath: entry.path),
      FileManager.default.isReadableFile(
        atPath: root.appendingPathComponent("web/dist/index.html").path)
    else {
      fail("无法读取研序项目文件。请检查文件夹是否移动，并允许研序访问「文稿」。\n\n\(root.path)")
      return
    }
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/bin/bash")
    p.arguments = [entry.path, "--no-browser"]
    p.currentDirectoryURL = root
    var env = ProcessInfo.processInfo.environment
    for k in [
      "BASH_ENV", "ENV", "PYTHONHOME", "PYTHONPATH", "VIRTUAL_ENV", "AR_PORT", "AR_HOME",
      "AR_VENV", "PYTHONSTARTUP",
    ] {
      env.removeValue(forKey: k)
    }
    if isBundled {
      let appSupport = URL(fileURLWithPath: NSHomeDirectory(), isDirectory: true)
        .appendingPathComponent("Library/Application Support/ContinuousYanxu", isDirectory: true)
      try? FileManager.default.createDirectory(at: appSupport, withIntermediateDirectories: true)
      env["AR_HOME"] = appSupport.path
      env["AR_VENV"] = appSupport.appendingPathComponent(".venv").path
    }
    env["PATH"] =
      "/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin:/opt/homebrew/bin:/Library/Frameworks/Python.framework/Versions/3.12/bin:"
      + NSHomeDirectory() + "/.local/bin"
    env["PYTHONUTF8"] = "1"
    env["NO_PROXY"] = ["127.0.0.1", "localhost", env["NO_PROXY"] ?? ""].joined(separator: ",")
    env["no_proxy"] = env["NO_PROXY"]
    #if LAUNCHER_TEST
      env["AR_HOME"] = env["TEST_HOME"]!
      env["AR_PORT"] = String(address.port!)
    #endif
    p.environment = env
    p.standardInput = FileHandle.nullDevice
    p.standardOutput = FileHandle.nullDevice
    p.standardError = FileHandle.nullDevice
    p.terminationHandler = { [weak self] child in
      Task { @MainActor in
        guard let self, self.process === child else { return }
        self.process = nil
        if self.quitting {
          self.finishQuit()
        } else {
          self.previousBootFailed = self.booting && child.terminationStatus != 0
          self.schedule(after: 0.35)
        }
      }
    }
    do {
      attempts += 1
      nextBoot = Date().addingTimeInterval(1)
      try p.run()
      process = p
      schedule(after: 0.25)
    } catch {
      fail("启动失败。\n" + error.localizedDescription)
    }
  }

  func quit(_ completion: @escaping () -> Void) {
    quitting = true
    timer?.invalidate()
    session.invalidateAndCancel()
    quitCompletion = completion
    guard let p = process, p.isRunning else {
      finishQuit()
      return
    }
    p.terminate()
    DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in
      self?.finishQuit()
    }
  }

  private func finishQuit() {
    let completion = quitCompletion
    quitCompletion = nil
    completion?()
  }
}
