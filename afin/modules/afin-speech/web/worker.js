// Nutqni matnga aylantirish (TinyASR, GPL-3.0) alohida oqimda ishlaydi, ekran qotmaydi. ios/AfinSpeechModule.swift dagi bilan bir xil qoidalar.
// Telegram serveri katta faylni bera olmaydi (20 MB da xato, 13 MB da yo'q), shuning uchun model bo'laklarda (afin-bot/build.sh)
const FILES = [['aa', 'ab', 'ac', 'ad', 'ae'].map((part) => `uz.tzf.gz.${part}`), ['silero_vad.onnx.gz']];
const CACHE = 'afin-ovoz-1';
const LONGEST = 60 * 16000;

let ex;
let models = 0;
let live = null;

const ERR = 512;
const put = (bytes) => {
  const at = ex.tinyasr_alloc(bytes.length);
  new Uint8Array(ex.memory.buffer, at, bytes.length).set(bytes);
  return at;
};
const read = (at) => {
  const memory = new Uint8Array(ex.memory.buffer);
  let end = at;
  while (memory[end]) end += 1;
  return new TextDecoder().decode(memory.slice(at, end));
};

/** Tezroq yig'ma faqat yangi brauzerlarda ishlaydi. */
async function engine() {
  for (const name of ['tinyasr-relaxed.wasm', 'tinyasr.wasm']) {
    const bytes = await (await fetch(name)).arrayBuffer();
    if (WebAssembly.validate(bytes)) {
      return (await WebAssembly.instantiate(bytes, { env: { now: () => performance.now() / 1000 } })).instance.exports;
    }
  }
  throw new Error('wasm');
}

async function download(name, onBytes) {
  const cache = await caches.open(CACHE).catch(() => null);
  const saved = await cache?.match(name);
  if (saved) return saved;
  const response = await fetch(name);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  const chunks = [];
  for (const reader = response.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    onBytes(value.length);
  }
  const blob = new Blob(chunks);
  // Joy yetmasa saqlanmaydi, keyingi safar qayta yuklanadi
  await cache?.put(name, new Response(blob)).catch(() => undefined);
  return new Response(blob);
}

const unzip = async (parts) => new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

async function load(total) {
  if (models) return;
  let got = 0;
  let shown = -1;
  const onBytes = (count) => {
    got += count;
    const percent = Math.min(99, Math.floor((got / total) * 100));
    if (percent !== shown) postMessage({ type: 'loading', percent });
    shown = percent;
  };
  ex ??= await engine();
  const [asr, vad] = await Promise.all(FILES.map(async (names) => unzip(await Promise.all(names.map(async (name) => (await download(name, onBytes)).blob())))));
  const a = put(asr);
  const v = put(vad);
  const err = ex.tinyasr_alloc(ERR);
  models = ex.tinyasr_load(a, asr.length, v, vad.length, err, ERR);
  const reason = models ? '' : read(err);
  ex.tinyasr_dealloc(a, asr.length);
  ex.tinyasr_dealloc(v, vad.length);
  ex.tinyasr_dealloc(err, ERR);
  if (!models) throw new Error(reason);
}

function end() {
  if (live) ex.tinyasr_session_free(live.session);
  live = null;
}

function begin() {
  end();
  const name = new TextEncoder().encode('uz-Latn\0');
  const lang = put(name);
  const session = ex.tinyasr_session_new(models, lang, 0, 0, 0, 0, 0);
  ex.tinyasr_dealloc(lang, name.length);
  if (!session) throw new Error('session');
  live = { session, committed: [], partial: [], loud: 0, heard: 0 };
}

function text() {
  let result = '';
  for (const word of [...live.committed, ...live.partial]) {
    // Pauzada model "davomi bor" deb "..." qo'yadi
    const clean = word.text.endsWith('...') ? word.text.slice(0, -3) : word.text;
    result += (result && word.join !== true ? ' ' : '') + clean;
  }
  return result;
}

function apply(json) {
  if (!json) throw new Error('javob yoʻq');
  for (const event of JSON.parse(read(json))) {
    if (event.type === 'commit') {
      live.committed.push(...(event.words ?? []));
      live.partial = [];
    }
    if (event.type === 'partial') live.partial = [...(event.open ?? []), ...(event.tail ?? [])];
  }
  return text();
}

function hear(samples) {
  if (!live || samples.length === 0) return;
  live.heard += samples.length;
  // Past ovoz kuchaytiriladi. 99-foizlik: "chiq" etgan tovush o'lchovni buzmasin.
  const level = samples.map(Math.abs).sort()[Math.floor((samples.length * 99) / 100)];
  live.loud = Math.max(level, live.loud * 0.99, 3e-4);
  const gain = Math.max(1, 0.1 / live.loud);
  const louder = samples.map((value) => Math.max(-1, Math.min(1, value * gain)));
  const bytes = new Uint8Array(louder.buffer);
  const at = put(bytes);
  const said = apply(ex.tinyasr_session_push(live.session, at, louder.length));
  ex.tinyasr_dealloc(at, bytes.length);
  postMessage({ type: 'text', text: said });
  if (live.heard >= LONGEST) postMessage({ type: 'interrupted' });
}

/** Buyruqlar kelgan tartibda bajariladi. */
let queue = Promise.resolve();
onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      if (data.type === 'load') await load(data.total);
      if (data.type === 'begin') begin();
      if (data.type === 'audio') return hear(data.samples);
      const result = data.type === 'finish' && live ? apply(ex.tinyasr_session_finish(live.session)) : '';
      if (data.type === 'finish' || data.type === 'cancel') end();
      postMessage({ type: 'done', id: data.id, result });
    } catch (error) {
      end();
      postMessage(data.type === 'audio' ? { type: 'interrupted' } : { type: 'failed', id: data.id, message: String(error) });
    }
    return undefined;
  });
};
