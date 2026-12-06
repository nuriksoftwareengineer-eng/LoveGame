// Мем шығару және дыбыс ойнату.
import { MEMES, SOUNDS, Q_MEMES, CLIP_POOLS, CATEGORIES, CLIPS } from "./memes.js";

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

// ---------- «колода»: видеолар араласып, бәрі шықпайынша қайталанбайды ----------
// Қайсысы шыққанын телефон есте сақтайды (localStorage).
const DECK_KEY = "lovegames.decks";
let decks = {};
try { decks = JSON.parse(localStorage.getItem(DECK_KEY)) || {}; } catch {}
export function deckPick(name, list) {
  if (!list || !list.length) return null;
  const ids = list.map((c) => c.video || c.emoji);
  let left = (decks[name] || []).filter((id) => ids.includes(id));
  if (!left.length) {
    left = [...ids].sort(() => Math.random() - 0.5);
    if (left.length > 1 && left[0] === decks["last:" + name]) left.push(left.shift());
  }
  const id = left.shift();
  decks[name] = left;
  decks["last:" + name] = id;
  try { localStorage.setItem(DECK_KEY, JSON.stringify(decks)); } catch {}
  return list[ids.indexOf(id)];
}
export const pickClip = (pool) => deckPick("pool:" + pool, CLIP_POOLS[pool]);

// Сұраққа арналған видео: нақты тізімнен, әйтпесе (өз ойыны) әр 3-сұрақта кездейсоқ
export function clipFor(gameId, q, index, ok) {
  const own = q.m?.[ok ? "ok" : "no"]; // өз ойынында адам өзі таңдаған мем
  if (own && CLIPS[own]) return CLIPS[own];
  const m = Q_MEMES[`${gameId}:${q.id}`];
  if (m) return ok ? m.ok : m.no;
  if (gameId === "custom" && index % 3 === 2) return pickClip(ok ? "ok" : "no");
  return null;
}

// ---------- МӘТІНДІ ТАЛДАУ ----------
const norm = (t) => " " + String(t || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ") + " ";
const tokens = (t) => norm(t).split(/[^\p{L}\p{N}+]+/u).filter(Boolean);

// Мәтіннен санат табу: әр сөз түбірге сәйкес келсе — ұпай
export function analyze(text) {
  const raw = norm(text);
  if (raw.trim().length < 2) return null;
  const toks = tokens(text);
  let best = null;
  for (const c of CATEGORIES) {
    let score = 0, hit = "";
    for (const w of c.words) {
      const phrase = /[^\p{L}\p{N}]/u.test(w); // бос орын, эмодзи, 18+
      const found = phrase ? (raw.includes(w) ? w.trim() : "") : toks.find((t) => t.startsWith(w));
      if (found) { score += c.w; hit ||= found; }
    }
    if (score && (!best || score > best.score)) best = { cat: c, score, hit };
  }
  return best;
}
// Санатқа сай видео (колодамен)
export const clipForCat = (cat) => deckPick("cat:" + cat.id, cat.clips);

// Екі жауаптың ұқсастығы (0…1): ортақ сөз түбірлері
export function similarity(a, b) {
  const st = (t) => new Set(tokens(t).filter((x) => x.length >= 3).map((x) => x.slice(0, 4)));
  const A = st(a), B = st(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  return n / Math.min(A.size, B.size);
}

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
  el.append(media);
  // видеода тек видеоның өзі (мәтіні memes.js-те сақталған, салыстыру үшін)
  if (!it.video) {
    const cap = document.createElement("div");
    cap.textContent = text;
    el.append(cap);
  }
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
