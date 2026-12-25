// Shows the screen of an iPhone / iPad connected with a cable, the way QuickTime Player does:
// macOS offers it as a capture device. Nothing is installed on the phone; it cannot be controlled.
//
//   ios-screen capture phone <maxSize> <bitRate> <fps> <name>
//   ios-screen capture test …            a moving test picture, no phone needed
//
// stdout: the packets scrcpy-server sends (12-byte header, then H.264 in Annex-B form), so that the
//         rest of ADB Kit treats both kinds of phone the same.
// stdin:  "key" | "shot <path>" | "rec <path>" | "recstop", one per line.
// stderr: one JSON object per line: ready, error, shot, rec, recstop.
import AVFoundation
import CoreImage
import CoreMediaIO
import ImageIO
import UniformTypeIdentifiers
import VideoToolbox

setvbuf(stdout, nil, _IOFBF, 1 << 16)
signal(SIGPIPE, SIG_DFL)

func tell(_ event: String, _ more: [String: Any] = [:]) {
  var o = more
  o["event"] = event
  guard let d = try? JSONSerialization.data(withJSONObject: o) else { return }
  FileHandle.standardError.write(d + Data([10]))
}

func die(_ code: String, _ message: String) -> Never {
  tell("error", ["code": code, "message": message])
  exit(2)
}

let flagSession: UInt64 = 1 << 63
let flagConfig: UInt64 = 1 << 62
let flagKey: UInt64 = 1 << 61

/// Everything below runs on one queue: frames, commands and encoder results.
let queue = DispatchQueue(label: "adbkit.screen")

func put(_ head: UInt64, _ data: Data) {
  var h = Data(capacity: 12)
  withUnsafeBytes(of: head.bigEndian) { h.append(contentsOf: $0) }
  withUnsafeBytes(of: UInt32(data.count).bigEndian) { h.append(contentsOf: $0) }
  h.withUnsafeBytes { _ = fwrite($0.baseAddress, 1, 12, stdout) }
  data.withUnsafeBytes { _ = fwrite($0.baseAddress, 1, data.count, stdout) }
  fflush(stdout)
}

func putSize(_ w: Int, _ h: Int) {
  var d = Data(capacity: 12)
  withUnsafeBytes(of: (UInt32(1) << 31).bigEndian) { d.append(contentsOf: $0) }
  withUnsafeBytes(of: UInt32(w).bigEndian) { d.append(contentsOf: $0) }
  withUnsafeBytes(of: UInt32(h).bigEndian) { d.append(contentsOf: $0) }
  d.withUnsafeBytes { _ = fwrite($0.baseAddress, 1, 12, stdout) }
  fflush(stdout)
}

/// Phone picture → smaller H.264 stream for the window.
final class Encoder {
  private var session: VTCompressionSession?
  private var scaler: VTPixelTransferSession?
  private var pool: CVPixelBufferPool?
  private var source = (w: 0, h: 0)
  private var size = (w: 0, h: 0)
  private var config = Data()
  private var wantKey = true
  private var lastSent = -1.0
  private let maxSize: Int, bitRate: Int, fps: Double

  init(maxSize: Int, bitRate: Int, fps: Int) {
    self.maxSize = maxSize
    self.bitRate = bitRate
    self.fps = Double(max(1, fps))
  }

  func requestKey() { wantKey = true }

  private func open(_ w: Int, _ h: Int) {
    if let s = session { VTCompressionSessionInvalidate(s) }
    session = nil
    source = (w, h)
    let k = maxSize > 0 ? min(1, Double(maxSize) / Double(max(w, h))) : 1
    size = (Int(Double(w) * k) & ~7, Int(Double(h) * k) & ~7)
    let st = VTCompressionSessionCreate(
      allocator: nil, width: Int32(size.w), height: Int32(size.h), codecType: kCMVideoCodecType_H264,
      encoderSpecification: [kVTVideoEncoderSpecification_EnableLowLatencyRateControl: false] as CFDictionary,
      imageBufferAttributes: nil, compressedDataAllocator: nil, outputCallback: nil, refcon: nil, compressionSessionOut: &session)
    guard st == noErr, let s = session else { die("encoder", "VTCompressionSessionCreate \(st)") }
    let set: [(CFString, Any)] = [
      (kVTCompressionPropertyKey_RealTime, true),
      (kVTCompressionPropertyKey_AllowFrameReordering, false),
      (kVTCompressionPropertyKey_ProfileLevel, kVTProfileLevel_H264_Main_AutoLevel),
      (kVTCompressionPropertyKey_AverageBitRate, bitRate),
      (kVTCompressionPropertyKey_ExpectedFrameRate, fps),
      (kVTCompressionPropertyKey_MaxKeyFrameIntervalDuration, 5)
    ]
    for (k, v) in set { VTSessionSetProperty(s, key: k, value: v as CFTypeRef) }
    pool = nil
    CVPixelBufferPoolCreate(nil, nil, [
      kCVPixelBufferPixelFormatTypeKey: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
      kCVPixelBufferWidthKey: size.w, kCVPixelBufferHeightKey: size.h, kCVPixelBufferIOSurfacePropertiesKey: [:] as CFDictionary
    ] as CFDictionary, &pool)
    if scaler == nil { VTPixelTransferSessionCreate(allocator: nil, pixelTransferSessionOut: &scaler) }
    config = Data()
    wantKey = true
    putSize(size.w, size.h)
  }

  func push(_ px: CVPixelBuffer, at: Double) {
    let w = CVPixelBufferGetWidth(px), h = CVPixelBufferGetHeight(px)
    if session == nil || source.w != w || source.h != h { open(w, h) }
    // A little slack, or a 60 fps source would give 20 instead of 30.
    if !wantKey && at - lastSent < 1 / fps - 0.004 { return }
    guard let s = session, let pool, let scaler else { return }
    var small: CVPixelBuffer?
    guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &small) == kCVReturnSuccess, let small,
      VTPixelTransferSessionTransferImage(scaler, from: px, to: small) == noErr else { return }
    let key = wantKey
    wantKey = false
    lastSent = at
    VTCompressionSessionEncodeFrame(
      s, imageBuffer: small, presentationTimeStamp: CMTime(seconds: at, preferredTimescale: 1_000_000), duration: .invalid,
      frameProperties: key ? [kVTEncodeFrameOptionKey_ForceKeyFrame: true] as CFDictionary : nil, infoFlagsOut: nil
    ) { [weak self] status, _, out in
      guard status == noErr, let out else { return }
      queue.async { self?.send(out, from: s) }
    }
  }

  private func send(_ b: CMSampleBuffer, from s: VTCompressionSession) {
    guard s === session, let block = CMSampleBufferGetDataBuffer(b) else { return } // of a size that is gone
    let start = Data([0, 0, 0, 1])
    let info = (CMSampleBufferGetSampleAttachmentsArray(b, createIfNecessary: false) as? [[CFString: Any]])?.first
    let key = !(info?[kCMSampleAttachmentKey_NotSync] as? Bool ?? false)
    if key, let f = CMSampleBufferGetFormatDescription(b) {
      var sets = Data(), n = 0
      CMVideoFormatDescriptionGetH264ParameterSetAtIndex(f, parameterSetIndex: 0, parameterSetPointerOut: nil, parameterSetSizeOut: nil, parameterSetCountOut: &n, nalUnitHeaderLengthOut: nil)
      for i in 0..<n {
        var p: UnsafePointer<UInt8>?, len = 0
        CMVideoFormatDescriptionGetH264ParameterSetAtIndex(f, parameterSetIndex: i, parameterSetPointerOut: &p, parameterSetSizeOut: &len, parameterSetCountOut: nil, nalUnitHeaderLengthOut: nil)
        if let p { sets += start + Data(bytes: p, count: len) }
      }
      if sets != config {
        config = sets
        put(flagConfig, sets)
      }
    }
    // Length-prefixed units → start codes.
    var raw = Data(count: CMBlockBufferGetDataLength(block))
    let total = raw.count
    guard raw.withUnsafeMutableBytes({ CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: total, destination: $0.baseAddress!) }) == noErr else { return }
    var at = 0
    while at + 4 <= total {
      let len = raw[at..<at + 4].reduce(0) { $0 << 8 | Int($1) }
      raw.replaceSubrange(at..<at + 4, with: start)
      at += 4 + len
    }
    let us = UInt64(max(0, CMSampleBufferGetPresentationTimeStamp(b).seconds) * 1_000_000)
    put((key ? flagKey : 0) | us, raw)
  }
}

/// Full-size MP4 on disk. The size of a video cannot change, so rotating the phone starts another file.
final class Recorder {
  private let base: String
  private var writer: AVAssetWriter?
  private var input: AVAssetWriterInput?
  private var adaptor: AVAssetWriterInputPixelBufferAdaptor?
  private var size = (w: 0, h: 0)
  private var first = 0.0, last = -1.0
  private var files: [String] = []
  private let closing = DispatchGroup()

  init(_ path: String) { base = path }

  private func next(_ w: Int, _ h: Int) {
    close(at: nil)
    let path = files.isEmpty ? base : base.replacingOccurrences(of: ".mp4", with: "-\(files.count + 1).mp4")
    try? FileManager.default.removeItem(atPath: path)
    guard let wr = try? AVAssetWriter(url: URL(fileURLWithPath: path), fileType: .mp4) else { return }
    let i = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: w & ~1, AVVideoHeightKey: h & ~1,
      AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 8_000_000]
    ])
    i.expectsMediaDataInRealTime = true
    let a = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: i, sourcePixelBufferAttributes: nil)
    wr.add(i)
    guard wr.startWriting() else { return }
    wr.startSession(atSourceTime: .zero)
    (writer, input, adaptor, size) = (wr, i, a, (w, h))
    files.append(path)
    last = -1
  }

  func push(_ px: CVPixelBuffer, at: Double) {
    let w = CVPixelBufferGetWidth(px), h = CVPixelBufferGetHeight(px)
    if writer == nil || size.w != w || size.h != h {
      next(w, h)
      first = at
    }
    guard let input, input.isReadyForMoreMediaData, at - first > last else { return }
    last = at - first
    adaptor?.append(px, withPresentationTime: CMTime(seconds: last, preferredTimescale: 90_000))
  }

  private func close(at: Double?) {
    guard let wr = writer else { return }
    input?.markAsFinished()
    // The last picture stays until now, even when nothing moved on the phone meanwhile.
    if let at { wr.endSession(atSourceTime: CMTime(seconds: max(last, at - first), preferredTimescale: 90_000)) }
    closing.enter()
    wr.finishWriting { self.closing.leave() }
    writer = nil
  }

  func stop(at: Double, _ done: @escaping ([String]) -> Void) {
    close(at: at)
    let files = files
    closing.notify(queue: queue) { done(files) }
  }
}

func savePng(_ px: CVPixelBuffer, _ path: String) -> Bool {
  let im = CIImage(cvPixelBuffer: px)
  guard let cg = CIContext().createCGImage(im, from: im.extent, format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)),
    let to = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, UTType.png.identifier as CFString, 1, nil) else { return false }
  CGImageDestinationAddImage(to, cg, nil)
  return CGImageDestinationFinalize(to)
}

final class Screen: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
  let encoder: Encoder
  var recorder: Recorder?
  var latest: CVPixelBuffer?
  let session = AVCaptureSession()
  private let zero = CACurrentMediaTime()
  var now: Double { CACurrentMediaTime() - zero }

  init(_ e: Encoder) { encoder = e }

  func frame(_ px: CVPixelBuffer) {
    if latest == nil { tell("ready", ["width": CVPixelBufferGetWidth(px), "height": CVPixelBufferGetHeight(px)]) }
    latest = px
    let t = now
    encoder.push(px, at: t)
    recorder?.push(px, at: t)
  }

  func captureOutput(_ output: AVCaptureOutput, didOutput b: CMSampleBuffer, from connection: AVCaptureConnection) {
    if let px = CMSampleBufferGetImageBuffer(b) { frame(px) }
  }

  func command(_ line: String) {
    let p = line.split(separator: " ", maxSplits: 1).map(String.init)
    switch p.first {
    case "key":
      encoder.requestKey()
      // A phone that shows a still picture may not send another one soon.
      if let px = latest { encoder.push(px, at: now) }
    case "shot":
      let ok = p.count > 1 && latest.map { savePng($0, p[1]) } ?? false
      tell("shot", ["ok": ok])
    case "rec":
      if p.count > 1, recorder == nil {
        recorder = Recorder(p[1])
        if let px = latest { recorder?.push(px, at: now) }
      }
      tell("rec", ["ok": recorder != nil])
    case "recstop":
      guard let r = recorder else { return tell("recstop", ["files": []]) }
      recorder = nil
      r.stop(at: now) { tell("recstop", ["files": $0]) }
    default: break
    }
  }
}

func allowPhones() {
  var p = CMIOObjectPropertyAddress(
    mSelector: CMIOObjectPropertySelector(kCMIOHardwarePropertyAllowScreenCaptureDevices),
    mScope: CMIOObjectPropertyScope(kCMIOObjectPropertyScopeGlobal), mElement: CMIOObjectPropertyElement(kCMIOObjectPropertyElementMain))
  var on: UInt32 = 1
  CMIOObjectSetPropertyData(CMIOObjectID(kCMIOObjectSystemObject), &p, 0, nil, 4, &on)
}

/// macOS gives the phone's screen an id of its own, unrelated to the UDID, so the name decides.
/// It shows up a moment after screen capture is allowed.
func findPhone(named name: String) -> AVCaptureDevice? {
  let kind: AVCaptureDevice.DeviceType
  if #available(macOS 14.0, *) { kind = .external } else { kind = .externalUnknown }
  for i in 0..<40 {
    let all = AVCaptureDevice.DiscoverySession(deviceTypes: [kind], mediaType: .muxed, position: .unspecified).devices
    let same = all.filter { $0.localizedName == name }
    if same.count > 1 { die("same-name", "two phones have this name") }
    if let d = same.first { return d }
    // The only phone there is, under a name that was changed or could not be read.
    if i > 12, all.count == 1 { return all[0] }
    RunLoop.main.run(until: Date().addingTimeInterval(0.25))
  }
  return nil
}

/// A moving picture that turns sideways every few seconds, to try everything without a phone.
func testPicture(_ screen: Screen) -> DispatchSourceTimer {
  let t = DispatchSource.makeTimerSource(queue: queue)
  var n = 0
  let ctx = CIContext()
  t.schedule(deadline: .now(), repeating: 1.0 / 60)
  t.setEventHandler {
    n += 1
    let wide = (n / 480) % 2 == 1
    let (w, h) = wide ? (2532, 1170) : (1170, 2532)
    var px: CVPixelBuffer?
    CVPixelBufferCreate(nil, w, h, kCVPixelFormatType_32BGRA, [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary, &px)
    guard let px else { return }
    let back = CIImage(color: CIColor(red: 0.1, green: 0.3, blue: 0.6)).cropped(to: CGRect(x: 0, y: 0, width: w, height: h))
    let box = CIImage(color: CIColor(red: 1, green: 0.8, blue: 0.2)).cropped(to: CGRect(x: (n * 9) % (w - 300), y: h / 2, width: 300, height: 300))
    ctx.render(box.composited(over: back), to: px)
    screen.frame(px)
  }
  t.resume()
  return t
}

let args = CommandLine.arguments
guard args.count >= 7, args[1] == "capture", let maxSize = Int(args[3]), let bitRate = Int(args[4]), let fps = Int(args[5]) else {
  die("usage", "ios-screen capture phone|test <maxSize> <bitRate> <fps> <name>")
}
let screen = Screen(Encoder(maxSize: maxSize, bitRate: bitRate, fps: fps))
var keep: [Any] = []

if args[2] == "test" {
  keep.append(testPicture(screen))
} else {
  allowPhones()
  switch AVCaptureDevice.authorizationStatus(for: .video) {
  case .denied, .restricted: die("denied", "camera access denied")
  case .notDetermined:
    let wait = DispatchSemaphore(value: 0)
    var yes = false
    AVCaptureDevice.requestAccess(for: .video) { yes = $0; wait.signal() }
    wait.wait()
    if !yes { die("denied", "camera access denied") }
  default: break
  }
  guard let phone = findPhone(named: args[6]) else { die("not-found", "the phone does not offer its screen") }
  guard let input = try? AVCaptureDeviceInput(device: phone) else { die("busy", "the phone's screen cannot be opened") }
  let output = AVCaptureVideoDataOutput()
  output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange]
  output.alwaysDiscardsLateVideoFrames = true
  output.setSampleBufferDelegate(screen, queue: queue)
  let s = screen.session
  s.beginConfiguration()
  guard s.canAddInput(input), s.canAddOutput(output) else { die("busy", "the phone's screen cannot be opened") }
  // Only the picture: the phone keeps playing its own sound.
  s.addInputWithNoConnections(input)
  s.addOutputWithNoConnections(output)
  guard let port = input.ports.first(where: { $0.mediaType == .video || $0.mediaType == .muxed }) else { die("busy", "no picture port") }
  let c = AVCaptureConnection(inputPorts: [port], output: output)
  guard s.canAddConnection(c) else { die("busy", "no picture connection") }
  s.addConnection(c)
  s.commitConfiguration()
  let nc = NotificationCenter.default
  keep.append(nc.addObserver(forName: AVCaptureDevice.wasDisconnectedNotification, object: phone, queue: nil) { _ in die("gone", "the phone was disconnected") })
  keep.append(nc.addObserver(forName: AVCaptureSession.runtimeErrorNotification, object: s, queue: nil) { n in
    die("stopped", (n.userInfo?[AVCaptureSessionErrorKey] as? Error)?.localizedDescription ?? "capture stopped")
  })
  s.startRunning()
  queue.asyncAfter(deadline: .now() + 12) {
    if screen.latest == nil { die("no-picture", "no picture from the phone") }
  }
}

Thread.detachNewThread {
  while let line = readLine() { queue.async { screen.command(line) } }
  // ADB Kit is gone: finish a recording that is still open, then leave.
  queue.async {
    guard let r = screen.recorder else { exit(0) }
    screen.recorder = nil
    r.stop(at: screen.now) { _ in exit(0) }
  }
}
RunLoop.main.run()
