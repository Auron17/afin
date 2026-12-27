Pod::Spec.new do |s|
  s.name           = 'AfinSpeech'
  s.version        = '1.0.0'
  s.summary        = 'Internetsiz oʻzbekcha nutqni matnga aylantirish (TinyASR)'
  s.author         = 'Afin'
  s.homepage       = 'https://afin.uz'
  s.license        = { :type => 'GPL-3.0-or-later', :file => 'LICENSE-TinyASR.txt' }
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  s.vendored_frameworks = 'TinyASR.xcframework'
  s.resources = ['models/uz.tzf', 'models/silero_vad.onnx']
end
