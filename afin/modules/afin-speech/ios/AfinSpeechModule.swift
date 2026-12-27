import AVFoundation
import ExpoModulesCore
import TinyASR

/// Mikrofondagi o'zbekcha gapni telefonning o'zida matnga aylantiradi. Ovoz saqlanmaydi va hech qayerga yuborilmaydi.
public final class AfinSpeechModule: Module {
  private static let longest = 60 * 16000
  /// Quyidagi hamma holat faqat shu navbatda o'qiladi va o'zgaradi.
  private let queue = DispatchQueue(label: "uz.afin.speech", qos: .userInitiated)
  private let microphone = Microphone()
  private var recognizer: Recognizer?
  private var live: Live?

  public func definition() -> ModuleDefinition {
    Name("AfinSpeech")
    Events("onText", "onInterrupted")

    AsyncFunction("requestPermission") { (promise: Promise) in
      let answer: @Sendable (Bool) -> Void = { promise.resolve($0) }
      if #available(iOS 17, *) {
        AVAudioApplication.requestRecordPermission(completionHandler: answer)
      } else {
        AVAudioSession.sharedInstance().requestRecordPermission(answer)
      }
    }

    AsyncFunction("start") {
      self.reset()
      let recognizer = try self.recognizer ?? Recognizer()
      self.recognizer = recognizer
      let live = try Live(recognizer)
      self.live = live
      do {
        try self.microphone.start(
          onSamples: { [weak self] samples in self?.queue.async { self?.hear(samples, live) } },
          onInterrupted: { [weak self] in self?.queue.async { self?.interrupt(live) } }
        )
      } catch {
        self.reset()
        throw error
      }
    }.runOnQueue(queue)

    // Odam ko'pincha oxirgi bo'g'in tugamasdan tugmani bosadi, shuning uchun yana chorak soniya eshitamiz.
    AsyncFunction("stop") { (promise: Promise) in
      self.queue.asyncAfter(deadline: .now() + 0.25) {
        self.microphone.stop()
        self.queue.async {
          defer { self.reset() }
          do { promise.resolve(try self.live?.finish() ?? "") } catch { promise.reject(error) }
        }
      }
    }

    AsyncFunction("cancel") { self.reset() }.runOnQueue(queue)

    OnAppEntersBackground {
      self.queue.async { if let live = self.live { self.interrupt(live) } }
    }

    OnDestroy {
      self.microphone.stop()
    }
  }

  private func reset() {
    microphone.stop()
    live = nil
  }

  private func hear(_ samples: [Float], _ current: Live) {
    guard live === current else { return }
    do {
      sendEvent("onText", ["text": try current.push(samples)])
      if current.heard >= Self.longest { interrupt(current) }
    } catch {
      interrupt(current)
    }
  }

  /// Qo'ng'iroq keldi, ilova yopildi yoki vaqt tugadi: mikrofon o'chadi, aytilgan gap `stop` bilan olinadi.
  private func interrupt(_ current: Live) {
    guard live === current else { return }
    microphone.stop()
    sendEvent("onInterrupted")
  }
}

private struct SpeechFailure: LocalizedError {
  let errorDescription: String?
  init(_ text: String) { errorDescription = text }
}

private final class Recognizer {
  fileprivate let models: OpaquePointer

  init() throws {
    guard let asr = Bundle.main.path(forResource: "uz", ofType: "tzf"),
      let vad = Bundle.main.path(forResource: "silero_vad", ofType: "onnx")
    else { throw SpeechFailure("Model fayli topilmadi") }
    var error = [CChar](repeating: 0, count: 512)
    guard let loaded = tinyasr_load_file(asr, vad, &error, error.count) else {
      throw SpeechFailure("Model ochilmadi: " + String(cString: error))
    }
    // Faqat tezkor yadrolar: sekinlari bilan aralashsa, umumiy tezlik tushadi (tinyasr.h).
    var cores: Int32 = 2
    var size = MemoryLayout<Int32>.size
    sysctlbyname("hw.perflevel0.physicalcpu", &cores, &size, nil, 0)
    tinyasr_set_threads(loaded, UInt32(max(1, cores)))
    models = loaded
  }

  deinit { tinyasr_free(models) }
}

/// Bitta gap: ovoz bo'laklari kiradi, shu paytgacha aytilgan butun matn chiqadi.
private final class Live {
  private struct Word: Decodable {
    let text: String
    let join: Bool?
  }
  private struct Event: Decodable {
    let type: String
    let words, open, tail: [Word]?
  }

  private let recognizer: Recognizer
  private let session: OpaquePointer
  private var committed: [Word] = []
  private var partial: [Word] = []
  private var loud: Float = 0
  private(set) var heard = 0

  init(_ recognizer: Recognizer) throws {
    var error = [CChar](repeating: 0, count: 512)
    guard let created = tinyasr_session_new(recognizer.models, "uz-Latn", nil, 0, 0, &error, error.count) else {
      throw SpeechFailure(String(cString: error))
    }
    self.recognizer = recognizer
    session = created
  }

  deinit { tinyasr_session_free(session) }

  func push(_ samples: [Float]) throws -> String {
    guard !samples.isEmpty else { return text }
    heard += samples.count
    // Past ovoz kuchaytiriladi. 99-foizlik: "chiq" etgan tovush o'lchovni buzmasin.
    let level = samples.map(abs).sorted()[samples.count * 99 / 100]
    loud = max(level, loud * 0.99, 3e-4)
    let gain = max(1, 0.1 / loud)
    let louder = samples.map { max(-1, min(1, $0 * gain)) }
    return try apply(tinyasr_session_push(session, louder, louder.count))
  }

  func finish() throws -> String { try apply(tinyasr_session_finish(session)) }

  private func apply(_ json: UnsafePointer<CChar>?) throws -> String {
    guard let json else { throw SpeechFailure("Model javob bermadi") }
    for event in try JSONDecoder().decode([Event].self, from: Data(String(cString: json).utf8)) {
      if event.type == "commit" {
        committed += event.words ?? []
        partial = []
      }
      if event.type == "partial" { partial = (event.open ?? []) + (event.tail ?? []) }
    }
    return text
  }

  private var text: String {
    (committed + partial).reduce(into: "") { result, word in
      // Pauzada model "davomi bor" deb "..." qo'yadi.
      let clean = word.text.hasSuffix("...") ? String(word.text.dropLast(3)) : word.text
      if !result.isEmpty && word.join != true { result += " " }
      result += clean
    }
  }
}

/// 16 kHz mono ovozni bo'lak-bo'lak beradi.
private final class Microphone {
  private var engine: AVAudioEngine?
  private var observers: [NSObjectProtocol] = []

  func start(onSamples: @escaping ([Float]) -> Void, onInterrupted: @escaping () -> Void) throws {
    let audio = AVAudioSession.sharedInstance()
    try audio.setCategory(.record, mode: .default)
    try audio.setActive(true)
    let engine = AVAudioEngine()
    self.engine = engine
    let native = engine.inputNode.outputFormat(forBus: 0)
    guard native.sampleRate > 0,
      let mono = AVAudioFormat(standardFormatWithSampleRate: native.sampleRate, channels: 1),
      let target = AVAudioFormat(standardFormatWithSampleRate: 16000, channels: 1),
      let converter = AVAudioConverter(from: mono, to: target)
    else { throw SpeechFailure("Mikrofon topilmadi") }
    engine.inputNode.installTap(onBus: 0, bufferSize: AVAudioFrameCount(native.sampleRate / 10), format: native) { buffer, _ in
      guard let source = buffer.floatChannelData?[0],
        let input = AVAudioPCMBuffer(pcmFormat: mono, frameCapacity: buffer.frameLength),
        let output = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: buffer.frameLength)
      else { return }
      input.frameLength = buffer.frameLength
      input.floatChannelData![0].update(from: source, count: Int(buffer.frameLength))
      var given = false
      converter.convert(to: output, error: nil) { _, status in
        status.pointee = given ? .noDataNow : .haveData
        defer { given = true }
        return given ? nil : input
      }
      onSamples(Array(UnsafeBufferPointer(start: output.floatChannelData![0], count: Int(output.frameLength))))
    }
    let center = NotificationCenter.default
    observers = [
      center.addObserver(forName: AVAudioSession.interruptionNotification, object: audio, queue: nil) { _ in onInterrupted() },
      // Quloqchin ulansa yoki uzilsa, ovoz formati o'zgaradi va engine to'xtaydi.
      center.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil) { _ in onInterrupted() },
    ]
    try engine.start()
  }

  func stop() {
    observers.forEach(NotificationCenter.default.removeObserver)
    observers = []
    guard let engine else { return }
    self.engine = nil
    engine.inputNode.removeTap(onBus: 0)
    engine.stop()
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }
}
