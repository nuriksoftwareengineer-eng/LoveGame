// LoveGames — барлық экрандар мен ойын логикасы.
// Ойындар content.js ішіндегі GAMES-тен алынады. Екі режим бар:
//   same  — «Біздің тарих»: екеуінің жауабы бір-бірімен салыстырылады
//   guess — «Мені қаншалықты білесің»: әркімнің болжамы серігінің шын жауабымен салыстырылады
import "./style.css";
import { AsciiBg, scramble } from "./ascii.js";
import { GAMES, T } from "./content.js";
import { loadState, saveState, encode, decode } from "./store.js";
import { play, meme, memeItem, clipFor, analyze, clipForCat, similarity, pickClip, prepare, unlockAudio, setMuted } from "./fun.js";
import { sanitizeDef, defToGame } from "./custom.js";
import { storyCard } from "./card.js";
import { CLIPS, JOKES_ANY } from "./memes.js";

const BASE = import.meta.env.BASE_URL;
const thumb = (key) => `${BASE}memes/thumbs/${CLIPS[key].video.split("/").pop().replace(".mp4", ".jpg")}`;

const app = document.getElementById("app");
if ("scrollRestoration" in history) history.scrollRestoration = "manual"; // қайта ашқанда бет жоғарыдан басталсын
const bg = new AsciiBg(document.getElementById("bg"), document.getElementById("fx"));
bg.preload(["tree", "city", "market", "home", "mountain"]);

const freshGame = () => ({ ans: {}, qi: 0, partnerCode: "", rv: { qi: 0, open: false, pts: {} }, think: {} });
let S = { lang: "kk", me: "", partner: "", date: "", cur: "story", games: {}, muted: false, customDef: null, ...(loadState() || {}) };
// Ойынды id бойынша табу (өз ойыны — S.customDef ішінде)
const gameById = (id) => (id === "custom" ? defToGame(S.customDef) : GAMES[id]);
if (!gameById(S.cur)) S.cur = "story";
setMuted(S.muted);
let screen = "home";
let afterSetup = null; // профильден кейін ашылатын ойын
let notice = "";
let idleT = 0; // 5 секунд таймері
let qStart = 0; // сұрақ ашылған уақыт
let qKey = "";
let wheelRot = 0;
let lastResult = null;
let rqClips = { key: "" }; // осы сұраққа дайындалған видео-мемдер
let thinkClip = null, thinkKey = "";
let winClip = null;

// ---------- көмекшілер ----------
const G = () => (S.games[S.cur] ||= freshGame()); // ағымдағы ойынның сақталған күйі
const GM = () => gameById(S.cur); // ағымдағы ойынның мазмұны
const QS = () => GM().questions;
const isGuess = () => GM().mode === "guess";
const t = () => T[S.lang];
const L = (o) => (o && typeof o === "object" ? o[S.lang] : o);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const filled = (x) => x !== undefined && x !== null && String(x).trim() !== "";
const $ = (s) => app.querySelector(s);
const save = () => saveState(S);
const go = (s) => { screen = s; save(); render(); enterFx(s); };

function answered(v, mode = GM().mode) {
  return mode === "guess" ? !!v && filled(v.s) && filled(v.g) : filled(v);
}
const countDone = (gid) => {
  const g = S.games[gid];
  const gm = gameById(gid);
  if (!g || !gm) return 0;
  return gm.questions.filter((q) => answered(g.ans[q.id], gm.mode)).length;
};
const isDone = () => QS().every((q) => answered(G().ans[q.id]));
// Барлық сұраққа жұмсалған ойлану уақыты (секунд)
const thinkTotal = (th = G().think) => Math.round(Object.values(th || {}).reduce((s, v) => s + (Number(v) || 0), 0));
const myPayload = () => {
  const o = { v: 1, g: S.cur, me: S.me, partner: S.partner, date: S.date, a: G().ans, t: thinkTotal() };
  if (S.cur === "custom") o.def = S.customDef;
  return o;
};
const partnerData = () => {
  const p = decode(G().partnerCode);
  return p && p.g === S.cur ? p : null;
};
const sameDef = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Сілтеме арқылы келген код: …/#c=LG1.xxxx  (hash серверге жіберілмейді)
{
  const p = decode(location.hash);
  if (p && p.g === "custom") {
    // серігінің сұрақтарын аламыз; басқа сұрақтар болса — өз ойынымызды ауыстырамыз
    const def = sanitizeDef(p.def);
    if (def && !sameDef(def, S.customDef)) {
      S.customDef = def;
      S.games.custom = freshGame();
    }
    if (!def) p.g = "";
  }
  if (p && gameById(p.g)) {
    S.cur = p.g;
    G().partnerCode = location.hash.match(/LG1\.[A-Za-z0-9_-]+/)[0];
    if (!S.date && p.date) S.date = p.date;
    notice = p.g;
    history.replaceState(null, "", location.pathname);
    save();
  }
}

function daysTogether(date) {
  if (!date) return null;
  const d = Math.floor((Date.now() - new Date(date).getTime()) / 864e5);
  return d > 0 ? d : null;
}

// ---------- иконкалар (SVG, түсі мәтіннен алынады) ----------
const PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  sound: '<path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  mute: '<path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  games: '<rect x="3" y="3" width="7.5" height="7.5" rx="2.2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2.2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2.2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2.2"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  heart: '<path d="M12 20.5s-7.5-4.6-9.6-9.2A5.3 5.3 0 0 1 12 6.2a5.3 5.3 0 0 1 9.6 5.1C19.5 15.9 12 20.5 12 20.5z"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};
const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[n]}</svg>`;

// ---------- есімге қазақша жалғау: Айгерімнің, Айгерімге, Айгерімді, Айгерім де ----------
const KK_V = "аәоөұүыіеэиуяю", KK_BACK = "аоұыуя";
function suf(name, kind) {
  const n = String(name || "").trim();
  if (S.lang !== "kk" || !/[а-яәғқңөұүһі]/i.test(n)) return kind === "da" && S.lang === "kk" ? n + " де" : n;
  const low = n.toLowerCase(), last = low.slice(-1);
  const lv = [...low].reverse().find((c) => KK_V.includes(c));
  const b = lv ? KK_BACK.includes(lv) : false;
  const pick = (x, y) => (b ? x : y);
  const vow = KK_V.includes(last) && last !== "у", nas = "мнң".includes(last), son = "лрйужзу".includes(last);
  if (kind === "gen") return n + (vow || nas ? pick("ның", "нің") : son ? pick("дың", "дің") : pick("тың", "тің"));
  if (kind === "acc") return n + (vow ? pick("ны", "ні") : son || nas ? pick("ды", "ді") : pick("ты", "ті"));
  if (kind === "dat") return n + (vow || nas || son ? pick("ға", "ге") : pick("қа", "ке"));
  if (kind === "da") return n + " " + (vow || nas || son ? pick("да", "де") : pick("та", "те"));
  return n;
}

// ---------- жалпы бөліктер ----------
const initial = (n) => (String(n || "").trim().charAt(0) || "?").toUpperCase();
const av = (name, k = 1, size = "") => `<span class="av av${k} ${size}">${esc(initial(name))}</span>`;
const SCENE_IC = { city: "🌃", market: "🎪", home: "🏠", mountain: "🏔️", tree: "🎄" };
const soundBtn = () => `<button class="ib" data-act="mute" aria-label="sound">${ic(S.muted ? "mute" : "sound")}</button>`;

// Сценалар бойынша бөлінген прогресс жолағы
function segBar(qi) {
  const q = QS()[qi];
  const at = q.scene.qs.findIndex((x) => x.id === q.id);
  return `<div class="segs">${GM().scenes.map((s, i) =>
    `<i><b style="width:${i < q.si ? 100 : i > q.si ? 0 : ((at + 1) / s.qs.length) * 100}%"></b></i>`).join("")}</div>`;
}

// Жоғарғы панель: o.back — артқа әрекеті, o.close — ✕ белгісі, o.title, o.sub, o.prog — сұрақ нөмірі
const top = (o = {}) => `
  <header class="appbar">
    ${o.back ? `<button class="ib" data-act="${o.back}" aria-label="back">${ic(o.close ? "close" : "back")}</button>` : `<span class="ib-sp"></span>`}
    <div class="ab-mid">${o.title ? `<b>${o.title}</b>` : ""}${o.sub ? `<small>${o.sub}</small>` : ""}</div>
    ${soundBtn()}
  </header>${o.prog !== undefined ? segBar(o.prog) : ""}`;

// Таб беттерінің тақырыбы
const pageHead = (title, sub) => `
  <header class="phead"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</div>${soundBtn()}</header>`;

// Қалқып тұрған таб-бар
const tabbar = (on) => `
  <nav class="tabbar"><div class="tabpill">
    ${[["home", "games", t().tabGames], ["results", "trophy", t().tabRes], ["setup", "heart", t().tabUs]].map(([s, i, l]) =>
      `<button class="tab ${on === s ? "on" : ""}" data-act="${s === "results" ? "tabRes" : s}" aria-label="${l}">${ic(i)}<span>${l}</span></button>`).join("")}
  </div></nav>`;

const gameTitle = () => `${GM().emoji} ${esc(L(GM().title))}`;
const allGames = () => [...Object.values(GAMES), ...(S.customDef ? [gameById("custom")] : [])];
// Ойынның күйі: [класс, белгі мәтіні]
function gameStatus(g) {
  const n = countDone(g.id), total = g.questions.length, st = S.games[g.id];
  if (st?.last) return ["done", `✓ ${st.last.pct}%`];
  if (n === total && st?.partnerCode) return ["ready", t().stReady];
  if (n === total) return ["wait", t().stWaitP(esc(suf(S.partner || "?", "acc")))];
  if (n) return ["prog", `${n} / ${total}`];
  return ["new", t().stNew];
}

// Шеңбер-прогресс (SVG)
function ringSvg(pct, size, stroke) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, h = size / 2;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <defs><linearGradient id="rg${size}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF4D7E"/><stop offset="1" stop-color="#FF8A5B"/></linearGradient></defs>
    <circle cx="${h}" cy="${h}" r="${r}" fill="none" class="ring-t" stroke-width="${stroke}"/>
    <circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="url(#rg${size})" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}" transform="rotate(-90 ${h} ${h})" class="ring-v" style="--c:${c}"/>
  </svg>`;
}

// Сұраққа жауап беру өрісі. f — қай өріс: "" (бір жауап), "s" (өзім), "g" (болжам)
function inputFor(q, v, f) {
  if (q.type === "text")
    return `<textarea class="txt" data-f="${f}" maxlength="200" rows="2" placeholder="${t().typeHere}">${esc(v || "")}</textarea>`;
  const opts = q.type === "who"
    ? [["me", `${esc(S.me)} (${t().me})`, initial(S.me)], ["partner", esc(S.partner), initial(S.partner)]]
    : L(q.opts).map((o, i) => [i, esc(o), "ABCDEF"[i]]);
  const own = q.type === "choice" && typeof v === "string"; // «өз жауабым»
  return `<div class="opts">${opts.map(([val, label, letter]) =>
    `<button class="opt ${v === val ? "on" : ""}" data-act="pick" data-f="${f}" data-v="${val}"><span class="ol">${esc(letter)}</span><span class="ot">${label}</span></button>`).join("")}
    ${q.type === "choice" ? `<button class="opt own ${own ? "on" : ""}" data-act="own" data-f="${f}"><span class="ol">✍️</span><span class="ot">${t().ownWords}</span></button>
    ${own ? `<textarea class="txt own-txt" data-f="${f}" maxlength="120" rows="2" placeholder="${t().ownPh}">${esc(v)}</textarea>` : ""}` : ""}</div>`;
}

// Жауапты көрсетуге дайындау (who → есім, choice → нұсқа мәтіні)
function show(q, v, who) {
  if (!filled(v)) return "—";
  if (q.type === "who") return v === "me" ? who.me : who.partner;
  if (q.type === "choice") return typeof v === "string" ? v : L(q.opts)[v] ?? "—";
  return v;
}

// Квест оқиғасы: {p} — серігінің есімі, {me} — өз есімі. Мәтін біртіндеп "басылып" шығады.
function storyHtml(q, me, partner) {
  if (!q.story) return "";
  const text = L(q.story).replaceAll("{p}", partner).replaceAll("{me}", me);
  return `<p class="story" data-type="${esc(text)}">${esc(text)}</p>`;
}

// Аударылатын карта: label — жоғарғы жазу, name — аватар әрпі, k — аватар түсі
function flip(label, text, open, i, k = 1, name = label) {
  return `
  <div class="flip ${open ? "open" : ""}" style="--d:${i * 180}ms">
    <div class="inner">
      <div class="face front"><span class="qm">?</span><span class="who">${esc(label)}</span></div>
      <div class="face back"><span class="fb-h">${av(name, k, "xs")}<span class="who">${esc(label)}</span></span><p>${esc(text)}</p></div>
    </div>
  </div>`;
}

function sceneCard(scene, si, nextAct, backAct) {
  const title = L(scene.title);
  return `${top({ back: backAct || "home", close: !backAct })}
  <main class="scene-intro">
    <span class="scene-chip">${SCENE_IC[scene.id] || "✨"} ${t().sceneN(si + 1)} / ${GM().scenes.length}</span>
    <h1 class="title" data-scr="${esc(title)}">${esc(title)}</h1>
    <p class="tag">${esc(L(scene.sub))}</p>
    <div class="actionbar row">
      ${backAct ? `<button class="btn secondary" data-act="${backAct}">${t().back}</button>` : ""}
      <button class="btn primary big" data-act="${nextAct}">${t().enter}</button>
    </div>
  </main>`;
}

let linkHint = false; // онбордингте «Менде сілтеме бар» түсіндірмесі

// ---------- экрандар ----------
const screens = {
  home() {
    bg.setScene("tree");
    // Алғашқы кіру: есімдер жоқ
    if (!S.me) {
      const fan = [["know", "a"], ["quest", "b"], ["story", "c"]].map(([id, c]) => {
        const g = GAMES[id];
        return `<div class="fc fc-${c}"><span class="fc-e">${g.emoji}</span><b>${esc(L(g.title))}</b><small>${t().qCount(g.questions.length)}</small></div>`;
      }).join("");
      return `
      <header class="appbar clear"><span class="brand">LG<b>♥</b></span><div></div><button class="ib txt" data-act="lang">${S.lang === "kk" ? "РУС" : "ҚАЗ"}</button></header>
      <main class="onb">
        ${notice ? `<p class="note">${t().gotCode}</p>` : ""}
        <div class="fan" aria-hidden="true">${fan}</div>
        <p class="over">${t().over}</p>
        <h1 class="display">${t().heroTitle}</h1>
        <p class="lead">${t().heroText}</p>
        <div class="chips">${t().chips.map((c) => `<span>${c}</span>`).join("")}</div>
        <div class="actionbar">
          <button class="btn primary big" data-act="setup">${t().start}</button>
          <button class="btn ghost" data-act="haveLink">${t().haveLink}</button>
          ${linkHint ? `<p class="fine">${t().linkHint}</p>` : ""}
        </div>
      </main>`;
    }
    const days = daysTogether(S.date);
    const list = allGames();
    const active = (g) => ["prog", "ready"].includes(gameStatus(g)[0]);
    const hg = list.find((g) => g.id === S.cur && active(g)) || list.find(active) || GAMES.story;
    const [hcls] = gameStatus(hg);
    const hn = countDone(hg.id), htot = hg.questions.length;
    const mins = Math.max(1, Math.round((htot - hn) * 1.2));
    const hero = `
      <button class="hero-card" data-act="open" data-g="${hg.id}">
        <span class="hc-emoji" aria-hidden="true">${hg.emoji}</span>
        <small class="over">${hcls === "ready" ? t().readyOver : hn ? t().contOver : t().startOver}</small>
        <b class="hc-title">${esc(L(hg.title))}</b>
        <span class="hc-sub">${hcls === "ready" ? t().partnerDone(esc(suf(S.partner, "da"))) : hn ? t().left(hn, htot, mins) : `${t().qCount(htot)} · ${t().mins(mins)}`}</span>
        <span class="hc-bar"><i style="width:${(hn / htot) * 100}%"></i></span>
        <span class="hc-btn">${hcls === "ready" ? t().openTogether : hn ? t().cont : t().start} ${ic("arrow")}</span>
      </button>`;
    const tiles = list.map((g, k) => {
      const n = countDone(g.id), total = g.questions.length;
      const [cls, label] = gameStatus(g);
      return `
      <button class="tile" data-act="open" data-g="${g.id}" style="--k:${k}">
        <span class="t-ic">${g.emoji}</span>
        <b>${esc(L(g.title))}</b>
        <small>${esc(g.custom ? t().customShort : t().short[g.id] || L(g.desc))}</small>
        <span class="tag t-${cls}">${label}</span>
        <span class="t-bar"><i style="width:${(n / total) * 100}%"></i></span>
      </button>`;
    }).join("");
    return `
    <main class="tabpage home">
      <header class="hhead">
        <span class="avs">${av(S.me, 1)}${av(S.partner, 2)}</span>
        <span class="hh-t"><b>${esc(S.me)} & ${esc(S.partner)}</b>${days ? `<small>❤️ <span data-count="${days}">0</span> ${t().days}</small>` : ""}</span>
        ${soundBtn()}
      </header>
      ${notice ? `<p class="note">${t().gotCode}</p>` : ""}
      ${hero}
      <div class="sec-row"><h2>${t().tabGames}</h2><small>${t().gamesN(list.length)}</small></div>
      <div class="tiles">
        ${tiles}
        <button class="tile build" data-act="build" style="--k:${list.length}">
          <span class="t-ic">🛠️</span>
          <b>${S.customDef ? t().editGame : t().ownGame}</b>
          <small>${t().customShort}</small>
          <span class="tag t-neutral">${t().makeTag}</span>
        </button>
      </div>
      <p class="fine">🔒 ${t().privacy}</p>
    </main>${tabbar("home")}`;
  },

  // Нәтижелер табы
  results() {
    bg.setScene("home");
    const list = allGames();
    const done = list.filter((g) => S.games[g.id]?.last).sort((a, b) => S.games[b.id].last.pct - S.games[a.id].last.pct);
    const best = done[0];
    const sub = (g, cls) => ({ ready: t().partnerDone(esc(suf(S.partner, "da"))), wait: t().youDone, prog: t().inProgress, new: t().notStarted }[cls] || "");
    const rows = list.map((g) => {
      const last = S.games[g.id]?.last;
      const [cls] = gameStatus(g);
      const n = countDone(g.id), total = g.questions.length;
      const tag = { ready: t().openShort, wait: "⏳", prog: `${n} / ${total}`, new: t().stNew }[cls];
      return `
      <button class="li" data-act="${last ? "openRes" : "open"}" data-g="${g.id}">
        <span class="li-ic">${g.emoji}</span>
        <span class="li-b"><b>${esc(L(g.title))}</b><small>${last ? esc(last.title) : sub(g, cls)}</small></span>
        ${last ? `<b class="li-pct">${last.pct}%</b>` : `<span class="tag t-${cls}">${tag}</span>`}
      </button>`;
    }).join("");
    return `
    <main class="tabpage">
      ${pageHead(t().tabRes, t().resSub)}
      ${best ? `
        <button class="best" data-act="openRes" data-g="${best.id}">
          <span class="best-ring">${ringSvg(S.games[best.id].last.pct, 76, 7)}<b>${S.games[best.id].last.pct}%</b></span>
          <span class="best-b"><small class="over gold">${t().best}</small><b>${esc(S.games[best.id].last.title)}</b><em>${best.emoji} ${esc(L(best.title))}</em></span>
        </button>` : `
        <div class="empty"><span>🏆</span><b>${t().emptyTitle}</b><p>${t().noRes}</p><button class="btn primary" data-act="home">${t().pickGame}</button></div>`}
      <h2 class="h2">${t().allGames}</h2>
      <div class="list">${rows}</div>
    </main>${tabbar("results")}`;
  },

  // «Біз»: жұп профилі және баптаулар
  setup() {
    bg.setScene("city");
    const days = daysTogether(S.date);
    const first = !!afterSetup || !S.me;
    return `${first ? top({ back: "home", title: t().couple }) : ""}
    <main class="tabpage">
      ${first ? "" : pageHead(t().tabUs)}
      <section class="couple-card">
        <span class="avs big">${av(S.me, 1, "lg")}<span class="hb">❤️</span>${av(S.partner, 2, "lg")}</span>
        <b class="cc-names">${S.me || S.partner ? `${esc(S.me || "?")} & ${esc(S.partner || "?")}` : t().couple}</b>
        ${days ? `<span class="cc-days"><b>${days}</b> ${t().days}</span>` : ""}
      </section>
      <h2 class="h2">${t().profile}</h2>
      <div class="list form">
        <label class="li"><span class="lb">${t().myName}</span><input id="me" data-pf maxlength="24" value="${esc(S.me)}" autocomplete="off" placeholder="…"></label>
        <label class="li"><span class="lb">${t().partnerName}</span><input id="partner" data-pf maxlength="24" value="${esc(S.partner)}" autocomplete="off" placeholder="…"></label>
        <label class="li"><span class="lb">${t().metDate}</span><input id="date" data-pf type="date" value="${esc(S.date)}"></label>
      </div>
      ${first ? `<div class="actionbar"><button class="btn primary big" data-act="saveSetup">${t().go}</button></div>` : `
      <h2 class="h2">${t().settings}</h2>
      <div class="list">
        <button class="li" data-act="lang"><span class="li-ic">${ic("globe")}</span><b class="lb">${t().langLbl}</b><span class="li-r">${t().langName} ›</span></button>
        <button class="li" data-act="mute"><span class="li-ic">${ic(S.muted ? "mute" : "sound")}</span><b class="lb">${t().soundLbl}</b><span class="switch ${S.muted ? "" : "on"}"><i></i></span></button>
        <div class="li"><span class="li-ic">${ic("lock")}</span><b class="lb">${t().privacyLbl}</b><span class="li-r mint">${t().onPhone}</span></div>
      </div>`}
    </main>${first ? "" : tabbar("setup")}`;
  },

  sceneIntro() {
    const q = QS()[G().qi];
    bg.setScene(q.scene.id);
    return sceneCard(q.scene, q.si, "toQ", G().qi > 0 ? "prevQ" : "home");
  },

  q() {
    const q = QS()[G().qi];
    bg.setScene(q.scene.id);
    const v = G().ans[q.id];
    const body = isGuess()
      ? `<div class="sec"><div class="lbl">${av(S.me, 1, "xs")} ${t().you}</div>${inputFor(q, v?.s, "s")}</div>
         <div class="sec"><div class="lbl">${av(S.partner, 2, "xs")} ${t().guessQ(esc(S.partner))}</div>${inputFor(q, v?.g, "g")}</div>`
      : inputFor(q, v, "");
    const last = G().qi === QS().length - 1;
    return `${top({ back: "prevQ", title: gameTitle(), sub: t().qOf(G().qi + 1, QS().length), prog: G().qi })}
    <main class="play">
      <span class="scene-chip">${SCENE_IC[q.scene.id] || "✨"} ${esc(L(q.scene.title))} · ${q.scene.time || t().sceneN(q.si + 1)}</span>
      ${storyHtml(q, S.me, S.partner)}
      <h1 class="qtitle">${esc(L(q))}</h1>
      ${body}
      <div class="actionbar"><button class="btn primary big" data-act="nextQ" ${answered(v) ? "" : "disabled"}>${last ? t().finish : `${t().next} ${ic("arrow")}`}</button></div>
    </main>`;
  },

  done() {
    bg.setScene("tree");
    const p = S.partner || "?";
    return `${top({ back: "editAnswers", title: gameTitle() })}
    <main class="tabpage done">
      <span class="badge" aria-hidden="true">🎉</span>
      <h1 class="display" data-scr="${esc(t().doneH)}">${esc(t().doneH)}</h1>
      <p class="lead">${t().doneBody(esc(suf(p, "gen")))}</p>
      <section class="step-card">
        <div class="step"><span class="num">1</span><b>${t().step1(esc(suf(p, "dat")))}</b></div>
        <button class="btn primary" data-act="share">${ic("share")} ${t().sendLink}</button>
        <button class="link" data-act="copy">${ic("copy")} <span>${t().orCopy}</span></button>
      </section>
      <section class="step-card">
        <div class="step"><span class="num n2">2</span><b>${t().step2(esc(p))}</b></div>
        <textarea id="pc" class="code" rows="2" placeholder="${t().codePh}" aria-label="${t().partnerCode}">${esc(G().partnerCode)}</textarea>
        <p class="err" id="err"></p>
        <button class="btn primary" data-act="together" ${G().partnerCode ? "" : "disabled"}>${t().openTogether}</button>
      </section>
    </main>`;
  },

  ready() {
    bg.setScene("home");
    const p = partnerData();
    const days = daysTogether(S.date || p.date);
    return `${top({ back: "home", title: gameTitle() })}
    <main class="center">
      <section class="ready-card">
        <span class="avs big">${av(S.me, 1, "lg")}<span class="hb">❤️</span>${av(p.me, 2, "lg")}</span>
        ${days ? `<p class="days"><b data-count="${days}">0</b> ${t().days}</p>` : ""}
        <h1 class="display" data-scr="${esc(t().readyTitle)}">${esc(t().readyTitle)}</h1>
        <p class="lead">${t().readyText}</p>
      </section>
      <div class="actionbar"><button class="btn primary big" data-act="rStart">${t().reveal} ✨</button></div>
    </main>`;
  },

  rScene() {
    const q = QS()[G().rv.qi];
    bg.setScene(q.scene.id);
    return sceneCard(q.scene, q.si, "toRq", null);
  },

  rq() {
    const q = QS()[G().rv.qi];
    const p = partnerData();
    bg.setScene(q.scene.id);
    const { open, pts } = G().rv;
    const a = G().ans[q.id], b = p.a[q.id];
    const pt = pts[q.id];
    let body, complete;

    if (isGuess()) {
      // екі бағыт: мен → ол (менің болжамым vs оның шын жауабы), ол → мен
      const dir = (key, guesser, owner, gk, ok, gv, rv, i) => {
        const v = pt?.[key];
        let verdict = "";
        if (open) {
          verdict = v === undefined
            ? `<div class="row two">
                 <button class="btn secondary" data-act="judge" data-dir="${key}" data-v="0">${t().wrong}</button>
                 <button class="btn primary" data-act="judge" data-dir="${key}" data-v="10">${t().right}</button>
               </div>`
            : `<p class="verdict sm ${v ? "ok" : "no"}">${v ? t().guessed : t().missed}</p>`;
          if (v === undefined && typeof gv?.g === "string" && typeof rv?.s === "string" && similarity(gv.g, rv.s) >= 0.5)
            verdict = `<p class="ai-hint">${t().aiSame}</p>` + verdict;
        }
        return `
        <div class="dir" data-key="${key}">
          <div class="dir-h">${esc(guesser)} → ${esc(owner)}</div>
          <div class="pair sm">
            ${flip(t().guessLbl(guesser), show(q, gv?.g), open, i, gk, guesser)}
            ${flip(t().realLbl(owner), show(q, rv?.s), open, i + 1, ok, owner)}
          </div>
          ${verdict}
        </div>`;
      };
      body = dir("ab", S.me, p.me, 1, 2, a, b, 0) + dir("ba", p.me, S.me, 2, 1, b, a, 2);
      complete = pt && pt.ab !== undefined && pt.ba !== undefined;
    } else {
      let verdict = "";
      if (open) {
        const hint = typeof a === "string" && typeof b === "string" && similarity(a, b) >= 0.5
          ? `<p class="ai-hint">${t().aiSame}</p>` : "";
        verdict = pt === undefined
          ? `${hint}<p class="judge">${t().judge}</p>
             <div class="row three">
               <button class="btn secondary" data-act="judge" data-v="0">${t().no}</button>
               <button class="btn secondary" data-act="judge" data-v="5">${t().half}</button>
               <button class="btn primary" data-act="judge" data-v="10">${t().yes}</button>
             </div>`
          : `<p class="verdict ${pt ? "ok" : "no"}">${pt ? t().match : t().diff}</p>`;
      }
      body = `<div class="pair">
          ${flip(S.me, show(q, a, S), open, 0, 1)}
          ${flip(p.me, show(q, b, p), open, 1, 2)}
        </div>${verdict}`;
      complete = pt !== undefined;
    }
    const last = G().rv.qi === QS().length - 1;

    return `${top({ back: "home", close: true, title: gameTitle(), sub: `${G().rv.qi + 1} / ${QS().length}`, prog: G().rv.qi })}
    <main class="play reveal">
      <section class="rcard">
        <span class="scene-chip">${SCENE_IC[q.scene.id] || "✨"} ${esc(L(q.scene.title))}${q.scene.time ? ` · ${q.scene.time}` : ""}</span>
        ${storyHtml(q, S.me, p.me)}
        <h2 class="rq-title">${esc(L(q))}</h2>
        ${open && ensureRqClips().cat ? `<div class="ai-chip">${ensureRqClips().cat.emoji} ${esc(L(ensureRqClips().cat.label))}</div>` : ""}
        ${body}
      </section>
      ${!open ? `<div class="actionbar"><button class="btn primary big" data-act="rOpen">${t().openAnswers} ✨</button></div>` : ""}
      ${open && complete ? `<div class="actionbar"><button class="btn primary big" data-act="rNext">${last ? t().seeResult : `${t().next} ${ic("arrow")}`}</button></div>` : ""}
    </main>`;
  },

  result() {
    bg.setScene("tree");
    const p = partnerData();
    const pts = G().rv.pts;
    const max = QS().length * 10;
    let pct, extra = "", stats = "", ptsLine = "", tiers;
    if (isGuess()) {
      const ab = QS().reduce((s, q) => s + (pts[q.id]?.ab || 0), 0);
      const ba = QS().reduce((s, q) => s + (pts[q.id]?.ba || 0), 0);
      pct = Math.round(((ab + ba) / (2 * max)) * 100);
      ptsLine = `${ab + ba} / ${2 * max} ${t().points}`;
      const bar = (from, to, v) => {
        const pc = Math.round((v / max) * 100);
        return `<div class="bar"><span>${esc(from)} → ${esc(to)}</span><div><i style="width:${pc}%"></i></div><b>${pc}%</b></div>`;
      };
      extra = `<div class="bars"><div class="lbl">${t().whoKnows}</div>${bar(S.me, p.me, ab)}${bar(p.me, S.me, ba)}</div>`;
      tiers = t().knowTiers;
    } else {
      const vals = QS().map((q) => pts[q.id] || 0);
      const total = vals.reduce((s, v) => s + v, 0);
      pct = Math.round((total / max) * 100);
      ptsLine = `${total} / ${max} ${t().points}`;
      const cnt = (x) => vals.filter((v) => v === x).length;
      stats = `<div class="stats">
        <div><b class="mint">${cnt(10)}</b><small>${t().stSame}</small></div>
        <div><b class="gold">${cnt(5)}</b><small>${t().stHalf}</small></div>
        <div><b class="rose">${cnt(0)}</b><small>${t().stDiff}</small></div>
      </div>`;
      tiers = t().tiers;
      if (GM().quest) {
        // Квест маршруты: әр қадамда кім не таңдады
        tiers = t().questTiers;
        const steps = QS().map((q) => {
          const a = G().ans[q.id], b = p.a[q.id];
          const same = a === b;
          const what = same
            ? `<span class="both">${esc(show(q, a))} <i>· ${t().both} 💞</i></span>`
            : `<span>${esc(S.me)}: ${esc(show(q, a))}</span><span>${esc(p.me)}: ${esc(show(q, b))}</span>`;
          return `<li class="${same ? "same" : ""}"><time>${q.first ? q.scene.time : ""}</time><div>${what}</div></li>`;
        }).join("");
        extra = `<div class="route"><div class="lbl">${t().route}</div><ol>${steps}</ol></div>`;
      }
    }
    const [, title, text] = tiers.find(([min]) => pct >= min);
    const w = winnerInfo(p, pct);
    lastResult = { pct, title, line: w.line };
    if (G().last?.pct !== pct || G().last?.title !== title) { G().last = { pct, title }; save(); }
    const phil = philosopher(p);
    return `${top({ back: "home", title: gameTitle() })}
    <main class="tabpage result">
      <div class="ring-big">${ringSvg(pct, 208, 14)}<div class="ring-n"><b><span data-count="${pct}">0</span>%</b><small>${ptsLine}</small></div></div>
      <div class="pair-names">${av(S.me, 1, "sm")}<span>${esc(S.me)} & ${esc(p.me)}</span>${av(p.me, 2, "sm")}</div>
      <h1 class="display center" data-scr="${esc(title)}">${esc(title)}</h1>
      <p class="lead center">${text}</p>
      ${stats}
      ${extra}
      <div class="winner">${esc(w.line)}</div>
      ${phil ? `<p class="fine">${esc(phil)}</p>` : ""}
      <div class="actions">
        <button class="btn primary big" data-act="toWish">${t().wishBtn}</button>
        <div class="row">
          <button class="btn secondary" data-act="story">${t().storyShort}</button>
          <button class="btn secondary" data-act="rStart">${t().againShort}</button>
        </div>
        <button class="link" data-act="reset">${t().reset}</button>
      </div>
    </main>`;
  },
  // Жеңімпаз тілек айтады / тең болса — шешуші раунд / команда ұтылса — жаза
  wish() {
    bg.setScene("tree");
    const p = partnerData();
    const w = winnerInfo(p);
    const g = G();
    const doneBtn = `<button class="btn ${g.wishDone ? "primary" : "ghost"}" data-act="wishDone">${g.wishDone ? t().done : t().notDone}</button>`;
    let body;
    if (w.kind === "duel" && w.who === "tie") {
      body = `
        <h2 class="h" data-scr="${esc(t().tie)}">${esc(t().tie)}</h2>
        <p>${t().tieText}</p>
        <div class="row two">
          <button class="btn primary" data-act="tieWin" data-v="me">👑 ${esc(S.me)}</button>
          <button class="btn primary" data-act="tieWin" data-v="p">👑 ${esc(p.me)}</button>
        </div>`;
    } else if (w.kind === "team" && !w.ok) {
      const list = t().forfeits;
      body = `
        <h2 class="h" data-scr="${esc(t().forfeitTitle)}">${esc(t().forfeitTitle)}</h2>
        <p>${t().forfeitText}</p>
        <div class="big-task">${esc(list[(g.forfeit || 0) % list.length])}</div>
        <div class="row two"><button class="btn ghost" data-act="reroll">${t().reroll}</button>${doneBtn}</div>`;
    } else {
      const head = w.kind === "team" ? t().wishBoth : t().wishFor(w.who === "me" ? S.me : p.me);
      const ideas = t().ideas;
      const n = ideas.length, seg = 360 / n;
      const grad = ideas.map((_, i) => `${i % 2 ? "#3a1020" : "#5a1a2a"} ${i * seg}deg ${(i + 1) * seg}deg`).join(",");
      const labels = ideas.map(([e], i) => `<span style="transform:rotate(${i * seg + seg / 2}deg) translateY(-104px)">${e}</span>`).join("");
      body = `
        <h2 class="h" data-scr="${esc(head)}">${esc(head)}</h2>
        <div class="wheel-wrap">
          <div class="pin">▼</div>
          <div class="wheel" style="background:conic-gradient(${grad});transform:rotate(${wheelRot}deg)">${labels}</div>
        </div>
        <button class="btn ghost" data-act="spin">${t().spin}</button>
        <textarea id="wish" class="txt" maxlength="200" rows="2" placeholder="${t().wishPh}">${esc(g.wish || "")}</textarea>
        <div class="row two"><button class="btn primary" data-act="saveWish">${t().saveWish}</button>${doneBtn}</div>`;
    }
    return `${top({ back: "toResult", title: gameTitle() })}
    <main class="center">
      <div class="card glass">
        <div class="chip">${esc(w.line)}</div>
        ${body}
      </div>
    </main>`;
  },

  // Өз ойыныңды жаса
  build() {
    bg.setScene("home");
    const d = S.draft;
    const types = [["text", t().typeText], ["choice", t().typeChoice], ...(d.mode === "same" ? [["who", t().typeWho]] : [])];
    const qs = d.qs.map((q, i) => `
      <div class="bq">
        <div class="bq-h">
          <b>${i + 1}</b>
          <select data-bf="type" data-i="${i}">${types.map(([v, l]) => `<option value="${v}" ${q.type === v ? "selected" : ""}>${l}</option>`).join("")}</select>
          ${d.qs.length > 1 ? `<button class="mini" data-act="bDel" data-i="${i}">✕</button>` : ""}
        </div>
        <input data-bf="text" data-i="${i}" maxlength="120" value="${esc(q.t)}" placeholder="${t().qPh}">
        ${q.type === "choice" ? `<div class="opts two">${[0, 1, 2, 3].map((k) =>
          `<input data-bf="opt" data-i="${i}" data-k="${k}" maxlength="40" value="${esc(q.o?.[k] || "")}" placeholder="${t().optPh(k + 1)}">`).join("")}</div>` : ""}
        <div class="bm"><span>${t().memeLbl}</span>${["ok", "no"].map((k) => {
          const key = q.m?.[k];
          return `<button class="bm-pick" data-act="bMeme" data-i="${i}" data-k="${k}">
            ${key && CLIPS[key] ? `<img src="${thumb(key)}" alt="">` : `<i>🎲</i>`}<b>${k === "ok" ? "✅" : "❌"}</b></button>`;
        }).join("")}</div>
      </div>`).join("");
    // мем таңдау галереясы
    const pk = S.pickMeme;
    const picker = pk ? `
      <div class="picker" data-act="pClose">
        <div class="picker-in glass">
          <div class="picker-h"><b>${pk.k === "ok" ? t().memeOk : t().memeNo}</b><button class="mini" data-act="pClose">✕</button></div>
          <div class="pgrid">
            <button class="pc ${!d.qs[pk.i]?.m?.[pk.k] ? "on" : ""}" data-act="pSet" data-v=""><i>🎲</i><span>${t().memeAuto}</span></button>
            ${Object.entries(CLIPS).map(([k, c]) => `
            <button class="pc ${d.qs[pk.i]?.m?.[pk.k] === k ? "on" : ""}" data-act="pSet" data-v="${k}">
              <img src="${thumb(k)}" alt="" loading="lazy"><span>${esc(L(c.text))}</span></button>`).join("")}
          </div>
        </div>
      </div>` : "";
    return `${top({ back: "home", title: "🛠️ " + esc(t().buildTitle) })}
    <main class="tabpage">
      <div class="card glass">
        <label>${t().gameName}<input data-bf="title" maxlength="40" value="${esc(d.title)}"></label>
        <div class="lbl">${t().modeLbl}</div>
        <div class="row two">
          <button class="btn ${d.mode === "same" ? "primary" : "ghost"}" data-act="bMode" data-v="same">${t().modeSame}</button>
          <button class="btn ${d.mode === "guess" ? "primary" : "ghost"}" data-act="bMode" data-v="guess">${t().modeGuess}</button>
        </div>
        ${qs}
        ${d.qs.length < 15 ? `<button class="btn ghost" data-act="bAdd">${t().addQ}</button>` : ""}
        <p class="err" id="err"></p>
        <button class="btn primary big" data-act="bSave">${t().saveGame}</button>
      </div>
    </main>${picker}`;
  },
};

// Ұпайлар: same → жалпы %, guess → екі бағыт
function scores() {
  const pts = G().rv.pts, max = QS().length * 10;
  if (isGuess()) {
    const ab = QS().reduce((s, q) => s + (pts[q.id]?.ab || 0), 0);
    const ba = QS().reduce((s, q) => s + (pts[q.id]?.ba || 0), 0);
    return { pct: Math.round(((ab + ba) / (2 * max)) * 100), ab, ba };
  }
  return { pct: Math.round((QS().reduce((s, q) => s + (pts[q.id] || 0), 0) / max) * 100) };
}

// Кім жеңді? guess — жекпе-жек (кім серігін жақсы біледі), same — команда (≥70%)
function winnerInfo(p) {
  const sc = scores();
  if (isGuess()) {
    let who = sc.ab > sc.ba ? "me" : sc.ba > sc.ab ? "p" : G().tieWinner || "tie";
    const line = who === "tie" ? t().tie : t().winner(who === "me" ? S.me : p.me);
    return { kind: "duel", who, line };
  }
  const ok = sc.pct >= 70;
  return { kind: "team", ok, line: ok ? t().teamWin : t().teamLose };
}

// Ең ұзақ ойланған адам — «философ»
function philosopher(p) {
  const mine = thinkTotal(), theirs = Number(p.t) || 0;
  if (!mine && !theirs) return "";
  return mine >= theirs ? t().philosopher(S.me, mine) : t().philosopher(p.me, Math.round(theirs));
}

// 5 секунд жауап болмаса — жоғарыдан кішкентай мем (бір сұраққа бір рет)
const idleShown = new Set();
const lastIdle = {};
function armIdle() {
  clearTimeout(idleT);
  if (screen !== "q") return;
  const q = QS()[G().qi];
  const key = S.cur + ":" + q.id;
  if (idleShown.has(key)) return;
  // қатарынан шықпасын: соңғы ойлану мемінен кейін кемі 2 сұрақ өтсін
  const gap = G().qi - (lastIdle[S.cur] ?? -9);
  if (Math.abs(gap) < 2) return;
  idleT = setTimeout(() => {
    if (screen !== "q" || QS()[G().qi] !== q || answered(G().ans[q.id])) return;
    idleShown.add(key);
    lastIdle[S.cur] = G().qi;
    if (thinkClip) memeItem(thinkClip, S.lang, "toast");
    else { meme("think", S.lang); play("think"); }
  }, 5000);
}

// Экранға кіргендегі эффектілер (сцена мемі мен дыбысы)
function enterFx(s) {
  if (s === "sceneIntro" || s === "rScene") {
    const q = QS()[s === "rScene" ? G().rv.qi : G().qi];
    play("scene_" + q.scene.id, "scene");
    meme("scene_" + q.scene.id, S.lang, "big");
  }
}

// Жазып жатқанда: адам 1.2 сек тоқтаса — мәтінді талдап, санатын көрсетеміз
// және сол санаттың кішкентай видеосын шығарамыз (бір сұраққа бір рет).
let typeT = 0;
const typeShown = new Set();
const jokeMemo = {};
// Жауапқа әзіл: санат табылса — соның әзілі (сөзін тырнақшамен), әйтпесе жалпы әзіл
function jokeFor(an, text, key) {
  const list = an ? an.cat.jokes?.[S.lang] : text.trim().length >= 8 ? JOKES_ANY[S.lang] : null;
  if (!list) return "";
  const id = key + ":" + (an ? an.cat.id : "any");
  jokeMemo[id] ??= (Math.random() * list.length) | 0; // бір сұрақта әзіл секіріп ауыспасын
  const w = String(an?.hit || "").slice(0, 24);
  return list[jokeMemo[id]].replace(/\{w\}/g, w).replace(/\{p\}/g, S.partner || (S.lang === "ru" ? "партнёр" : "серігің"));
}

function liveType(ta) {
  clearTimeout(typeT);
  typeT = setTimeout(() => {
    if (!ta.isConnected || screen !== "q") return;
    const an = analyze(ta.value);
    const key = S.cur + ":" + QS()[G().qi].id + ":" + (ta.dataset.f || "");
    const joke = ta.dataset.f === "g" ? "" : jokeFor(an, ta.value, key); // болжау өрісінде әзіл жоқ
    let bub = ta.previousElementSibling?.classList.contains("ai-joke") ? ta.previousElementSibling : null;
    if (!joke) { bub?.remove(); return; }
    if (!bub) {
      bub = document.createElement("div");
      bub.className = "ai-joke";
      ta.before(bub);
    }
    if (bub.dataset.j !== joke) {
      bub.dataset.j = joke;
      bub.textContent = `${an ? an.cat.emoji : "🤖"} ${joke}`;
      bub.style.animation = "none"; void bub.offsetWidth; bub.style.animation = "";
    }
    if (!an) return;
    const qkey = S.cur + ":" + QS()[G().qi].id;
    if (typeShown.has(qkey)) return;
    typeShown.add(qkey);
    clearTimeout(idleT); // ойлану мемі қабаттаспасын
    memeItem(clipForCat(an.cat), S.lang, "toast");
  }, 1200);
}

// Сәйкес / сәйкес емес реакциясы
function react(ok) {
  const clip = rqClips[ok ? "ok" : "no"];
  if (clip) return memeItem(clip, S.lang, "big"); // видеоның өз дыбысы бар
  play(ok ? "match" : "mismatch");
  meme(ok ? "match" : "mismatch", S.lang);
}

// Осы сұрақтың жазбаша жауаптары (өз сөзі не еркін мәтін)
function answerTexts(q) {
  const p = partnerData();
  const flat = (x) => (x && typeof x === "object" ? [x.s, x.g] : [x]);
  const mine = flat(G().ans[q.id]).filter((x) => typeof x === "string");
  const theirs = flat(p?.a[q.id]).filter((x) => typeof x === "string");
  return { mine, theirs, all: [...mine, ...theirs].join(" ") };
}

// Сұраққа видеолар: мәтіннен санат табылса — соның видеосы, әйтпесе сұрақтың өз видеосы
function ensureRqClips() {
  const q = QS()[G().rv.qi];
  const key = S.cur + ":" + q.id;
  if (rqClips.key === key) return rqClips;
  const i = QS().indexOf(q);
  rqClips = { key, ok: clipFor(S.cur, q, i, true), no: clipFor(S.cur, q, i, false), cat: null };
  const an = analyze(answerTexts(q).all);
  if (an) {
    rqClips.cat = an.cat;
    rqClips.ok = rqClips.no = clipForCat(an.cat);
  }
  prepare([rqClips.ok, rqClips.no]);
  return rqClips;
}

// Келесі видеоларды алдын ала жүктеу
function prepClips() {
  if (screen === "rq") ensureRqClips();
  if (screen === "q") {
    const key = S.cur + ":" + QS()[G().qi].id;
    if (thinkKey !== key) { thinkKey = key; thinkClip = pickClip("think"); prepare([thinkClip]); }
  }
  if (screen === "ready" || (screen === "rq" && G().rv.qi >= QS().length - 2)) {
    winClip ||= pickClip("win");
    prepare([winClip]);
  }
}

const emptyDraft = () => ({
  title: "",
  mode: "same",
  qs: [{ type: "text", t: "" }, { type: "choice", t: "", o: ["", "", "", ""] }, { type: "who", t: "" }],
});

function heartsAt(el) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  bg.burst(r.left + r.width / 2, r.top + r.height / 2, 34);
}

// Жауапты сақтау: бір жауап немесе {s, g}
function setVal(f, val) {
  const q = QS()[G().qi];
  if (isGuess()) G().ans[q.id] = { ...(G().ans[q.id] || {}), [f]: val };
  else G().ans[q.id] = val;
  save();
  const btn = $('[data-act="nextQ"]');
  if (btn) btn.disabled = !answered(G().ans[q.id]);
}

function continueGame() {
  if (isDone()) return go("done");
  go(QS()[G().qi]?.first ? "sceneIntro" : "q");
}

// ---------- әрекеттер ----------
const actions = {
  home() { notice = ""; go("home"); },
  lang() { S.lang = S.lang === "kk" ? "ru" : "kk"; save(); rerender(); },
  setup() { afterSetup = null; go("setup"); },
  tabRes() { notice = ""; go("results"); },
  openRes(el) { S.cur = el.dataset.g; go(partnerData() ? "result" : "done"); },
  open(el) {
    S.cur = el.dataset.g;
    notice = "";
    if (!S.me || !S.partner) { afterSetup = S.cur; return go("setup"); }
    continueGame();
  },
  reset() {
    if (!confirm(t().resetAsk)) return;
    S.games[S.cur] = freshGame();
    go("home");
  },
  saveSetup() {
    const me = $("#me").value.trim(), partner = $("#partner").value.trim();
    if (!me || !partner) { (!me ? $("#me") : $("#partner")).focus(); return; }
    Object.assign(S, { me, partner, date: $("#date").value });
    if (afterSetup) { S.cur = afterSetup; afterSetup = null; continueGame(); }
    else go("home");
  },
  toQ() { go("q"); },
  pick(el) {
    const q = QS()[G().qi];
    const v = el.dataset.v;
    setVal(el.dataset.f, q.type === "choice" ? Number(v) : v);
    // бетті қайта салмай, тек таңдауды белгілейміз (скролл секірмесін)
    el.parentElement.querySelectorAll(".opt").forEach((b) => b.classList.toggle("on", b === el));
    el.parentElement.querySelector(".own-txt")?.remove();
    armIdle(); // guess режимінде екінші жауап әлі жоқ болуы мүмкін
  },
  // «Өз сөзім»: нұсқаның орнына өз мәтінін жазады
  own(el) {
    const f = el.dataset.f;
    const q = QS()[G().qi];
    const cur = isGuess() ? G().ans[q.id]?.[f] : G().ans[q.id];
    if (typeof cur !== "string") setVal(f, "");
    const y = scrollY;
    render();
    scrollTo(0, y);
    app.querySelector(`.own-txt[data-f="${f}"]`)?.focus();
  },
  nextQ() {
    const q = QS()[G().qi];
    const v = G().ans[q.id];
    if (!answered(v)) return;
    // мәтінді тазалау
    const tr = (x) => (typeof x === "string" ? x.trim() : x);
    G().ans[q.id] = isGuess() ? { s: tr(v.s), g: tr(v.g) } : tr(v);
    // ойлану уақыты (бір сұраққа ең көбі 120 сек)
    const th = (G().think ||= {});
    th[q.id] = Math.min(120, Math.round(((th[q.id] || 0) + (performance.now() - qStart) / 1000) * 10) / 10);
    if (G().qi === QS().length - 1) {
      go("done");
      setTimeout(() => heartsAt($(".h")), 200);
      return;
    }
    G().qi++;
    go(QS()[G().qi].first ? "sceneIntro" : "q");
  },
  prevQ() {
    if (screen === "q" && QS()[G().qi].first) return go("sceneIntro");
    if (G().qi === 0) return go("home");
    G().qi--;
    go("q");
  },
  editAnswers() { G().qi = QS().length - 1; go("q"); },
  async copy(el) {
    try { await navigator.clipboard.writeText(encode(myPayload())); } catch {}
    (el.querySelector("span") || el).textContent = t().copied;
  },
  haveLink() { linkHint = !linkHint; rerender(); },
  async share() {
    const url = `${location.origin}${location.pathname}#c=${encode(myPayload())}`;
    if (navigator.share) {
      try { await navigator.share({ title: "LoveGames", text: t().shareText, url }); } catch {}
    } else {
      try { await navigator.clipboard.writeText(`${t().shareText} ${url}`); } catch {}
      const c = $('[data-act="copy"] span'); if (c) c.textContent = t().copied;
    }
  },
  together() {
    const raw = $("#pc").value;
    const p = decode(raw);
    const err = $("#err");
    if (!p) { err.textContent = t().badCode; return; }
    if (p.g !== S.cur) { err.textContent = t().wrongGame(L(gameById(p.g)?.title) || "?"); return; }
    if (p.g === "custom" && !sameDef(sanitizeDef(p.def), S.customDef)) { err.textContent = t().diffDef; return; }
    if (raw.includes(encode(myPayload()))) { err.textContent = t().sameCode; return; }
    G().partnerCode = raw.match(/LG1\.[A-Za-z0-9_-]+/)[0];
    go("ready");
  },
  rStart() { G().rv = { qi: 0, open: false, pts: {} }; go("rScene"); },
  toRq() { go("rq"); },
  rOpen() {
    const q = QS()[G().rv.qi];
    const p = partnerData();
    const a = G().ans[q.id], b = p.a[q.id];
    G().rv.open = true;
    let hit = false;
    const num = (x) => typeof x === "number";
    if (isGuess()) {
      if (q.type !== "text" && [a?.s, a?.g, b?.s, b?.g].every(num)) {
        G().rv.pts[q.id] = { ab: a?.g === b?.s ? 10 : 0, ba: b?.g === a?.s ? 10 : 0 };
        hit = G().rv.pts[q.id].ab || G().rv.pts[q.id].ba;
      }
    } else if (q.type === "choice" && num(a) && num(b)) {
      G().rv.pts[q.id] = a === b ? 10 : 0;
      hit = a === b;
    } else if (q.type === "who") {
      const ok = a && b && a !== b; // "мен" ↔ "серігім" = бір адам
      G().rv.pts[q.id] = ok ? 10 : 0;
      hit = ok;
    }
    save();
    render();
    const scored = G().rv.pts[q.id] !== undefined;
    if (hit) setTimeout(() => heartsAt($(".pair")), 650);
    if (scored) setTimeout(() => screen === "rq" && react(!!hit), 700);
  },
  judge(el) {
    const q = QS()[G().rv.qi];
    const v = Number(el.dataset.v);
    const key = el.dataset.dir;
    if (isGuess()) G().rv.pts[q.id] = { ...(G().rv.pts[q.id] || {}), [key]: v };
    else G().rv.pts[q.id] = v;
    save();
    render();
    if (v) heartsAt(key ? $(`.dir[data-key="${key}"] .pair`) : $(".pair"));
    if (!isGuess()) react(v > 0);
    else {
      const pt = G().rv.pts[q.id];
      if (pt.ab !== undefined && pt.ba !== undefined) react(pt.ab > 0 || pt.ba > 0);
    }
  },
  rNext() {
    G().rv.open = false;
    if (G().rv.qi === QS().length - 1) {
      go("result");
      if (winClip) memeItem(winClip, S.lang, "big");
      else { play("win"); meme("win", S.lang, "big"); }
      winClip = null;
      setTimeout(() => { heartsAt($(".ring-big")); setTimeout(() => heartsAt($(".ring-big")), 500); }, 300);
      return;
    }
    G().rv.qi++;
    go(QS()[G().rv.qi].first ? "rScene" : "rq");
  },
  mute(el) {
    S.muted = !S.muted;
    setMuted(S.muted);
    save();
    if (screen === "setup") return rerender();
    app.querySelectorAll('[data-act="mute"]').forEach((b) => (b.innerHTML = ic(S.muted ? "mute" : "sound")));
  },
  // --- тілек / жаза ---
  toWish() { go("wish"); },
  toResult() { go("result"); },
  tieWin(el) { G().tieWinner = el.dataset.v; save(); render(); play("win"); },
  reroll() {
    const n = t().forfeits.length;
    G().forfeit = ((G().forfeit || 0) + 1 + Math.floor(Math.random() * (n - 1))) % n;
    save(); render();
  },
  wishDone() { G().wishDone = !G().wishDone; save(); render(); if (G().wishDone) heartsAt($(".card")); },
  saveWish(el) {
    G().wish = $("#wish").value.trim();
    save();
    el.textContent = "✓";
  },
  spin(el) {
    const ideas = t().ideas, n = ideas.length, seg = 360 / n;
    const k = Math.floor(Math.random() * n);
    const a = k * seg + seg / 2;
    wheelRot = wheelRot - (wheelRot % 360) + 1800 + (360 - a);
    $(".wheel").style.transform = `rotate(${wheelRot}deg)`;
    el.disabled = true;
    play("think");
    setTimeout(() => {
      if (screen !== "wish") return;
      const ta = $("#wish");
      ta.value = ideas[k].join(" ");
      G().wish = ta.value;
      save();
      el.disabled = false;
      play("match");
      heartsAt($(".wheel"));
    }, 3700);
  },
  async story(el) {
    const p = partnerData();
    if (!p || !lastResult) return;
    el.disabled = true;
    try {
      await storyCard({
        names: `${S.me} ♥ ${p.me}`,
        pct: lastResult.pct,
        title: lastResult.title,
        line: lastResult.line,
        game: `${GM().emoji} ${L(GM().title)}`,
        url: location.origin + location.pathname,
        bgCanvas: document.getElementById("bg"),
      });
    } finally { el.disabled = false; }
  },
  // --- өз ойыныңды жаса ---
  build() {
    const d = S.customDef;
    S.draft = d
      ? { title: d.title, mode: d.mode, qs: d.qs.map((q) => ({ type: q.type, t: q.t, o: q.o ? [...q.o, "", "", ""].slice(0, 4) : ["", "", "", ""], m: q.m ? { ...q.m } : undefined })) }
      : emptyDraft();
    go("build");
  },
  bMode(el) {
    S.draft.mode = el.dataset.v;
    if (S.draft.mode === "guess") S.draft.qs.forEach((q) => { if (q.type === "who") q.type = "text"; });
    save(); rerender();
  },
  bAdd() {
    S.draft.qs.push({ type: "text", t: "", o: ["", "", "", ""] });
    save(); render();
    window.scrollTo(0, document.body.scrollHeight);
    app.querySelectorAll('[data-bf="text"]')[S.draft.qs.length - 1]?.focus();
  },
  // мем таңдау
  bMeme(el) { S.pickMeme = { i: Number(el.dataset.i), k: el.dataset.k }; rerender(); },
  pClose(el, e) {
    if (e && e.target !== el) return; // галереяның ішін басқанда жабылмасын
    S.pickMeme = null; rerender();
  },
  pSet(el) {
    const { i, k } = S.pickMeme;
    const q = S.draft.qs[i];
    q.m = { ...(q.m || {}) };
    if (el.dataset.v) { q.m[k] = el.dataset.v; memeItem(CLIPS[el.dataset.v], S.lang, "big"); }
    else delete q.m[k];
    S.pickMeme = null;
    save(); rerender();
  },
  bDel(el) { S.draft.qs.splice(Number(el.dataset.i), 1); save(); rerender(); },
  bSave() {
    const d = S.draft;
    const bad = d.qs.some((q) => !q.t.trim() || (q.type === "choice" && (q.o || []).filter((o) => o.trim()).length < 2));
    const def = sanitizeDef(d);
    if (bad || !def) { $("#err").textContent = t().bInvalid; return; }
    if (!sameDef(def, S.customDef)) { S.customDef = def; S.games.custom = freshGame(); }
    S.cur = "custom";
    delete S.draft;
    if (!S.me || !S.partner) { afterSetup = "custom"; return go("setup"); }
    continueGame();
  },
};

app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  actions[el.dataset.act]?.(el, e);
});

// Мәтін жазған сайын сақтаймыз (бет жаңарса да жоғалмайды)
app.addEventListener("input", (e) => {
  if (e.target.matches("[data-pf]") && screen === "setup" && !afterSetup && S.me) {
    const v = e.target.value.trim();
    if (e.target.id === "date" || v) { S[e.target.id] = v; save(); }
  }
  if (e.target.id === "pc") { const b = $('[data-act="together"]'); if (b) b.disabled = !e.target.value.trim(); }
  if (e.target.matches("textarea.txt[data-f]")) { setVal(e.target.dataset.f, e.target.value); armIdle(); liveType(e.target); }
  const bf = e.target.dataset.bf;
  if (bf && S.draft && bf !== "type") {
    const q = S.draft.qs[Number(e.target.dataset.i)];
    if (bf === "title") S.draft.title = e.target.value;
    else if (bf === "text") q.t = e.target.value;
    else if (bf === "opt") (q.o ||= ["", "", "", ""])[Number(e.target.dataset.k)] = e.target.value;
    save();
  }
});

// Сұрақ түрін ауыстырғанда — экранды қайта саламыз
app.addEventListener("change", (e) => {
  if (e.target.dataset.bf === "type" && S.draft) {
    const q = S.draft.qs[Number(e.target.dataset.i)];
    q.type = e.target.value;
    q.o ||= ["", "", "", ""];
    save(); rerender();
  }
});

// Телефонда дыбыс бірінші басудан кейін ғана рұқсат етіледі
addEventListener("pointerdown", unlockAudio, { passive: true });

// Бетті қайта салу, бірақ скролл орнында қалсын
function rerender() {
  const y = scrollY;
  render();
  scrollTo(0, y);
}

function render() {
  // Серіктес коды жоқ болса, ашу экрандарына кіргізбейміз
  if (["ready", "rScene", "rq", "result", "wish"].includes(screen) && !partnerData()) screen = "done";
  if (screen === "build" && !S.draft) S.draft = emptyDraft();
  clearTimeout(idleT);
  app.innerHTML = screens[screen]();
  document.documentElement.lang = S.lang;
  document.body.dataset.s = screen;
  document.body.classList.toggle("tabs", !!app.querySelector(".tabbar"));
  app.querySelectorAll("[data-scr]").forEach((el) => scramble(el, el.dataset.scr));
  app.querySelectorAll("[data-count]").forEach(countUp);
  app.querySelectorAll("[data-type]").forEach(typeOut);
  window.scrollTo(0, 0);
  if (screen === "q") {
    // таймер тек жаңа сұрақта басталады (тіл ауыстырсаң — жалғаса береді)
    const key = S.cur + ":" + QS()[G().qi].id;
    if (key !== qKey) { qKey = key; qStart = performance.now(); }
    armIdle();
  } else qKey = "";
  prepClips();
}

// Баспа машинкасы эффектісі (биіктік алдын ала сақталады, карта секірмейді)
function typeOut(el) {
  const text = el.dataset.type;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.style.minHeight = el.offsetHeight + "px";
  let i = 0;
  const tick = () => {
    if (!el.isConnected) return;
    i += 2;
    el.textContent = text.slice(0, i);
    if (i < text.length) setTimeout(tick, 22);
  };
  tick();
}

function countUp(el) {
  const to = Number(el.dataset.count), start = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - start) / 1200);
    el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

render();
