// Мем шығару және дыбыс ойнату.
import { MEMES, SOUNDS } from "./memes.js";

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

// Мем: экранның жоғарғы жағынан түседі, ештеңені баспайды, өзі жоғалады
let layer, hideT;
export function meme(event, lang = "kk", size = "toast") {
  const it = pick("m:" + event, MEMES[event]);
  if (!it) return;
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "meme-layer";
    layer.setAttribute("aria-live", "polite");
    document.body.appendChild(layer);
  }
  clearTimeout(hideT);
  const el = document.createElement("div");
  el.className = `meme ${size}`;
  const text = (it.text && (it.text[lang] || it.text.kk)) || "";
  let media;
  if (it.img) {
    media = document.createElement("img");
    media.src = BASE + it.img;
    media.alt = "";
  } else if (it.video) {
    media = document.createElement("video");
    Object.assign(media, { src: BASE + it.video, autoplay: true, muted: true, loop: true, playsInline: true });
  } else {
    media = document.createElement("div");
    media.className = "memoji";
    media.textContent = it.emoji || "✨";
  }
  const cap = document.createElement("div");
  cap.textContent = text;
  el.append(media, cap);
  layer.replaceChildren(el);
  hideT = setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 450);
  }, it.ms || (size === "big" ? 2200 : 2600));
}
