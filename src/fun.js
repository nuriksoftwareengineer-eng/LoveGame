// Мем шығару және дыбыс ойнату.
import { MEMES, SOUNDS, Q_MEMES, CLIP_POOLS, TEXT_MEMES } from "./memes.js";

const BASE = import.meta.env.BASE_URL;
let ctx = null;
let muted = false;
const last = {};

// Телефонда дыбыс тек адам экранды басқаннан кейін ғана ойнайды
export function unlockAudio() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
  } catch {}
}
export const setMuted = (v) => (muted = !!v);

// Тізімнен кездейсоқ таңдау (бір нәрсе қатарынан екі рет шықпасын)
function pick(key, list) {
  if (!list || !list.length) return null;
  if (list.length === 1) return list[0];
  let i;
  do i = (Math.random() * list.length) | 0;
  while (i === last[key]);
  last[key] = i;
  return list[i];
}

// Кодпен жасалған дыбыстар (нота жиіліктері, Гц)
const SYNTH = {
  chime: [[880, 0, 0.25], [1320, 0.08, 0.35]],
  match: [[523, 0, 0.15], [659, 0.1, 0.15], [784, 0.2, 0.3]],
  fail: [[330, 0, 0.2], [247, 0.15, 0.35]],
  boop: [[440, 0, 0.12], [370, 0.1, 0.15]],
  fanfare: [[523, 0, 0.15], [659, 0.12, 0.15], [784, 0.24, 0.15], [1047, 0.36, 0.5]],
};

function synth(name) {
  if (!ctx || !SYNTH[name]) return;
  const t0 = ctx.currentTime;
  for (const [f, at, dur] of SYNTH[name]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + at);
    g.gain.exponentialRampToValueAtTime(0.18, t0 + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0 + at);
    o.stop(t0 + at + dur + 0.05);
  }
}

// event: "match", "scene_home"… Жоқ болса fallback ("scene") ойналады
export function play(event, fallback) {
  if (muted) return;
  const src = pick("s:" + event, SOUNDS[event] || SOUNDS[fallback]);
  if (!src) return;
  if (src.startsWith("synth:")) return synth(src.slice(6));
  try {
    const a = new Audio(BASE + src);
    a.volume = 0.7;
    a.play().catch(() => {});
  } catch {}
}

// ---------- видео-мемдер ----------
// Видеолар алдын ала жүктеледі. Телефон дыбысты видеоны тек адам экранды
// басқаннан кейін ойнатуға рұқсат береді, сондықтан әр басуда дайын видеоларды
// бір сәт "оятып" қоямыз (prime).
const vids = new Map();
const pending = new Set();
function vidEl(src) {
  let el = vids.get(src);
  if (!el) {
    el = document.createElement("video");
    Object.assign(el, { preload: "auto", playsInline: true, src: BASE + src });
    el.setAttribute("playsinline", "");
    vids.set(src, el);
    pending.add(el);
  }
  return el;
}
export function prepare(items) {
  for (const it of items) if (it?.video) vidEl(it.video);
}
function prime() {
  for (const el of pending) {
    try {
      el.muted = false;
      const pr = el.play();
      el.pause();
      pr?.catch(() => {});
    } catch {}
  }
  pending.clear();
}
addEventListener("pointerdown", prime, { passive: true });

// Сұраққа арналған видео: нақты тізімнен, әйтпесе (өз ойыны) әр 3-сұрақта кездейсоқ
export function clipFor(gameId, qid, index, ok) {
  const m = Q_MEMES[`${gameId}:${qid}`];
  if (m) return ok ? m.ok : m.no;
  if (gameId === "custom" && index % 3 === 2) return pick("c:" + ok, ok ? CLIP_POOLS.ok : CLIP_POOLS.no);
  return null;
}
// Жауаптың мәтініне қарап видео таңдау (кілт сөздер)
export function clipByText(text) {
  const tx = " " + String(text || "").toLowerCase().replace(/\s+/g, " ") + " ";
  if (tx.trim().length < 2) return null;
  return TEXT_MEMES.find((r) => r.words.some((w) => tx.includes(w)))?.clip || null;
}
export const pickClip = (pool) => pick("p:" + pool, CLIP_POOLS[pool]);

// Мем: экранның жоғарғы жағынан түседі, ештеңені баспайды, өзі жоғалады
export function meme(event, lang = "kk", size = "toast") {
  memeItem(pick("m:" + event, MEMES[event]), lang, size);
}

let layer, hideT, playing;
export function memeItem(it, lang = "kk", size = "toast") {
  if (!it) return;
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "meme-layer";
    layer.setAttribute("aria-live", "polite");
    document.body.appendChild(layer);
  }
  clearTimeout(hideT);
  if (playing) { playing.pause(); playing = null; }
  const el = document.createElement("div");
  el.className = `meme ${size}${it.video ? " vid" : ""}`;
  const text = (it.text && (it.text[lang] || it.text.kk)) || "";
  let media, ms = it.ms || (size === "big" ? 2200 : 2600);
  if (it.img) {
    media = document.createElement("img");
    media.src = BASE + it.img;
    media.alt = "";
  } else if (it.video) {
    media = vidEl(it.video);
    pending.delete(media);
    media.muted = muted;
    media.loop = false;
    try { media.currentTime = 0; } catch {}
    media.play().catch(() => { media.muted = true; media.play().catch(() => {}); });
    playing = media;
    // видео біткенше көрсетеміз (ең көбі 9 сек)
    ms = Math.min(9000, ((media.duration || 6) * 1000) | 0);
    media.onended = () => hide(el, 0);
  } else {
    media = document.createElement("div");
    media.className = "memoji";
    media.textContent = it.emoji || "✨";
  }
  const cap = document.createElement("div");
  cap.textContent = text;
  el.append(media, cap);
  layer.replaceChildren(el);
  hideT = setTimeout(() => hide(el), ms);
}

function hide(el) {
  clearTimeout(hideT);
  if (!el.isConnected || el.classList.contains("out")) return;
  el.classList.add("out");
  setTimeout(() => {
    el.querySelector("video")?.pause();
    el.remove();
  }, 450);
}
