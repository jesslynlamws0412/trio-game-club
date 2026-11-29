/**
 * 声音：全部用浏览器自带的 WebAudio 现场合成（没有任何音频文件，不占流量，也没有版权问题）。
 * 背景音乐和音效有各自的音量，也可以一键静音；设置保存在这个浏览器里。
 * 浏览器规定必须先有用户点击才能发声，所以第一次点击时才会真正开始。
 *
 * 听感：柔和的正弦/三角波 + 低通滤波 + 一点混响；音乐是 C 大调“1-5-6-4”和弦进行，
 * 配铺底和弦、琶音、钟琴旋律和很轻的沙锤，节奏 88 BPM。
 */
export interface SoundSettings {
  muted: boolean;
  music: number; // 0~1
  sfx: number; // 0~1
  motion: boolean; // 画面震动与闪光（juice.ts），和声音设置存在一起
}

const KEY = 'trio-sound';
let settings: SoundSettings = { muted: false, music: 0.35, sfx: 0.7, motion: true };
try {
  const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  if (raw && typeof raw === 'object') settings = { ...settings, ...raw };
} catch {
  /* 隐私模式下可能不可用，用默认值 */
}

let ctx: AudioContext | null = null;
let musicGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let reverb: ConvolverNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let musicTimer: ReturnType<typeof setTimeout> | null = null;
let musicOn = false;
const listeners = new Set<() => void>();

export const getSound = () => settings;
export function subscribeSound(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 现场生成一段渐弱的立体声噪声当作混响的“房间” */
function makeImpulse(c: AudioContext, seconds = 1.8, decay = 2.6): AudioBuffer {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

function ac(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      const c = ctx!;
      reverb = c.createConvolver();
      reverb.buffer = makeImpulse(c);
      const wet = c.createGain();
      wet.gain.value = 0.9;
      reverb.connect(wet);
      wet.connect(c.destination);

      musicGain = c.createGain();
      const warm = c.createBiquadFilter(); // 磨掉刺耳的高频
      warm.type = 'lowpass';
      warm.frequency.value = 4200;
      musicGain.connect(warm);
      warm.connect(c.destination);
      const mSend = c.createGain();
      mSend.gain.value = 0.32;
      warm.connect(mSend);
      mSend.connect(reverb);

      sfxGain = c.createGain();
      sfxGain.connect(c.destination);
      const sSend = c.createGain();
      sSend.gain.value = 0.16;
      sfxGain.connect(sSend);
      sSend.connect(reverb);

      noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      applyGains();
    }
    if (ctx!.state === 'suspended') void ctx!.resume();
    return ctx;
  } catch {
    return null;
  }
}

function applyGains() {
  if (musicGain) musicGain.gain.value = settings.muted ? 0 : settings.music * 0.9;
  if (sfxGain) sfxGain.gain.value = settings.muted ? 0 : settings.sfx;
}

export function setSound(patch: Partial<SoundSettings>) {
  settings = { ...settings, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
  applyGains();
  if (musicOn) {
    if (settings.muted || settings.music === 0) stopMusic(false);
  } else if (!settings.muted && settings.music > 0 && ctx) startMusic();
  listeners.forEach((f) => f());
}

// ───── 音效 ─────
const sfxOff = () => settings.muted || settings.sfx === 0;

function tone(freq: number, dur: number, type: OscillatorType = 'triangle', vol = 0.25, delay = 0, slideTo?: number) {
  const c = ac();
  if (!c || !sfxGain || sfxOff()) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(sfxGain);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

/** 钟琴音色：基音 + 一个略失谐的高八度泛音，衰减较长，听起来清脆不刺耳 */
function bell(freq: number, delay = 0, vol = 0.28, dur = 0.7) {
  tone(freq, dur, 'sine', vol, delay);
  tone(freq * 2.01, dur * 0.5, 'sine', vol * 0.3, delay);
}

function noise(dur: number, vol = 0.2, delay = 0, hp = 800) {
  const c = ac();
  if (!c || !sfxGain || sfxOff()) return;
  const t0 = c.currentTime + delay;
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = hp;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f);
  f.connect(g);
  g.connect(sfxGain);
  src.start(t0);
}

export const sfx = {
  click: () => tone(740, 0.06, 'sine', 0.14, 0, 620),
  correct: () => {
    bell(659.25, 0, 0.26, 0.5);
    bell(783.99, 0.1, 0.26, 0.5);
    bell(1046.5, 0.2, 0.3, 0.9);
  },
  wrong: () => {
    tone(262, 0.22, 'triangle', 0.22, 0, 196);
    tone(196, 0.32, 'triangle', 0.2, 0.16, 147);
  },
  start: () => {
    bell(523.25, 0, 0.24, 0.5);
    bell(659.25, 0.1, 0.24, 0.5);
    bell(783.99, 0.2, 0.28, 0.9);
  },
  tick: () => tone(880, 0.05, 'sine', 0.16),
  go: () => bell(1174.66, 0, 0.3, 0.8),
  win: () => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(f, i * 0.13, 0.26, 0.7));
    bell(1318.5, 0.55, 0.3, 1.4);
    tone(261.63, 1.2, 'sine', 0.2, 0.55);
  },
  lose: () => {
    [392, 349.23, 311.13, 261.63].forEach((f, i) => tone(f, 0.3, 'triangle', 0.2, i * 0.2));
  },
  dice: () => {
    for (let i = 0; i < 6; i++) noise(0.04, 0.2, i * 0.06, 1800 + i * 300);
  },
  flip: () => {
    noise(0.05, 0.14, 0, 3000);
    tone(900, 0.05, 'sine', 0.1, 0.02, 520);
  },
  pop: () => tone(560, 0.09, 'sine', 0.28, 0, 300),
  coin: () => {
    bell(987.77, 0, 0.22, 0.35);
    bell(1318.5, 0.07, 0.24, 0.8);
  },
  boom: () => {
    noise(0.35, 0.28, 0, 200);
    tone(120, 0.3, 'triangle', 0.3, 0, 45);
  },
  roll: () => {
    for (let i = 0; i < 10; i++) noise(0.08, 0.14, i * 0.07, 400);
  },
};

// ───── 背景音乐 ─────
// 8 小节一轮：C – G – Am – F – C – G – F – G（流行歌里最常见、最顺耳的进行）
const BPM = 88;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const EIGHTH = BEAT / 2;

// 每个和弦：低音根音 + 三个和弦音（中音区）
const CHORDS = [
  { root: 65.41, notes: [261.63, 329.63, 392.0] }, // C
  { root: 98.0, notes: [246.94, 293.66, 392.0] }, // G
  { root: 110.0, notes: [261.63, 329.63, 440.0] }, // Am
  { root: 87.31, notes: [261.63, 349.23, 440.0] }, // F
  { root: 65.41, notes: [261.63, 329.63, 392.0] }, // C
  { root: 98.0, notes: [246.94, 293.66, 392.0] }, // G
  { root: 87.31, notes: [261.63, 349.23, 440.0] }, // F
  { root: 98.0, notes: [246.94, 293.66, 392.0] }, // G
];
// 旋律音（五声音阶，高八度）：0=C5 1=D5 2=E5 3=G5 4=A5 5=C6
const MEL = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
// 每小节 8 个八分音符位置，-1 为休止
const MELODY = [
  [2, -1, 3, -1, 4, -1, 3, -1],
  [2, -1, 1, -1, 0, -1, -1, -1],
  [4, -1, 3, -1, 2, -1, 3, -1],
  [0, -1, 2, -1, 1, -1, 0, -1],
  [3, -1, 4, -1, 5, -1, 4, -1],
  [3, -1, 2, -1, 1, -1, -1, -1],
  [2, -1, 3, -1, 2, -1, 0, -1],
  [1, -1, 2, -1, 1, -1, 0, -1],
];
// 琶音走向：根 3 5 8 5 3 的和弦音下标
const ARP = [0, 1, 2, 1, 2, 1, 0, 1];

let bar = 0;
let nextBarTime = 0;

function note(freq: number, t: number, dur: number, type: OscillatorType, vol: number, attack = 0.015, detune = 0) {
  if (!ctx || !musicGain) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  o.detune.value = detune;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(musicGain);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function shaker(t: number, vol: number) {
  if (!ctx || !musicGain || !noiseBuf) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 7000;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  src.connect(f);
  f.connect(g);
  g.connect(musicGain);
  src.start(t, Math.random() * 0.5, 0.1);
}

function scheduleBar() {
  if (!musicOn || !ctx) return;
  const i = bar % CHORDS.length;
  const cycle = Math.floor(bar / CHORDS.length);
  const chord = CHORDS[i];
  const t0 = Math.max(nextBarTime, ctx.currentTime + 0.08);

  // 铺底和弦：慢起慢收的两层（正弦 + 轻微失谐的三角波），像弦乐垫底
  chord.notes.forEach((f) => {
    note(f, t0, BAR * 1.05, 'sine', 0.07, 0.35);
    note(f, t0, BAR * 1.05, 'triangle', 0.025, 0.35, 6);
  });
  // 低音：第 1、3 拍
  note(chord.root, t0, BEAT * 1.8, 'sine', 0.2, 0.02);
  note(chord.root, t0 + BEAT * 2, BEAT * 1.6, 'sine', 0.16, 0.02);
  // 琶音：每个八分音符一粒，音量有轻重
  ARP.forEach((k, s) => {
    note(chord.notes[k] * 2, t0 + s * EIGHTH, EIGHTH * 1.8, 'triangle', s % 2 === 0 ? 0.075 : 0.05, 0.008);
  });
  // 旋律（钟琴）：奇数轮不放旋律，留一点呼吸
  if (cycle % 2 === 0) {
    MELODY[i].forEach((m, s) => {
      if (m < 0) return;
      const t = t0 + s * EIGHTH;
      note(MEL[m], t, BEAT * 1.4, 'sine', 0.11, 0.008);
      note(MEL[m] * 2.01, t, BEAT * 0.6, 'sine', 0.025, 0.008);
    });
  }
  // 沙锤：反拍，很轻
  for (let b = 0; b < 4; b++) shaker(t0 + b * BEAT + EIGHTH, 0.05);

  nextBarTime = t0 + BAR;
  bar++;
  // 提前一点调度下一小节，避免两小节之间出现空隙
  musicTimer = setTimeout(scheduleBar, Math.max(200, (nextBarTime - ctx.currentTime - 0.3) * 1000));
}

export function startMusic() {
  if (musicOn || settings.muted || settings.music === 0) return;
  if (!ac()) return;
  musicOn = true;
  nextBarTime = 0;
  scheduleBar();
}

export function stopMusic(_fade = true) {
  musicOn = false;
  if (musicTimer) clearTimeout(musicTimer);
  musicTimer = null;
}

/** 第一次点击页面时调用：解锁音频并开始背景音乐 */
export function unlockAudio() {
  ac();
  if (!musicOn && !settings.muted && settings.music > 0) startMusic();
}
