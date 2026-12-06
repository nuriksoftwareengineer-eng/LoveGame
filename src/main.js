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

// ---------- жалпы бөліктер ----------
const top = () => `
  <header class="top">
    <button class="logo" data-act="home">LG<b>♥</b></button>
    <span class="tools">
      <button class="lang" data-act="mute" aria-label="sound">${S.muted ? "🔇" : "🔊"}</button>
      <button class="lang" data-act="lang">${S.lang === "kk" ? "РУС" : "ҚАЗ"}</button>
    </span>
  </header>`;

const progress = (i, n) => `
  <div class="prog"><div style="width:${((i + 1) / n) * 100}%"></div></div>
  <div class="prog-n">${i + 1} / ${n}</div>`;

// Сұраққа жауап беру өрісі. f — қай өріс: "" (бір жауап), "s" (өзім), "g" (болжам)
function inputFor(q, v, f) {
  if (q.type === "text")
    return `<textarea class="txt" data-f="${f}" maxlength="200" rows="2" placeholder="${t().typeHere}">${esc(v || "")}</textarea>`;
  const opts = q.type === "who"
    ? [["me", `${esc(S.me)} (${t().me})`], ["partner", esc(S.partner)]]
    : L(q.opts).map((o, i) => [i, esc(o)]);
  const own = q.type === "choice" && typeof v === "string"; // «өз сөзім» жауабы
  return `<div class="opts">${opts.map(([val, label]) =>
    `<button class="opt ${v === val ? "on" : ""}" data-act="pick" data-f="${f}" data-v="${val}">${label}</button>`).join("")}
    ${q.type === "choice" ? `<button class="opt own ${own ? "on" : ""}" data-act="own" data-f="${f}">${t().ownWords}</button>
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

function flip(label, text, open, i) {
  return `
  <div class="flip ${open ? "open" : ""}" style="--d:${i * 180}ms">
    <div class="inner">
      <div class="face front"><pre>?</pre><span>${esc(label)}</span></div>
      <div class="face back"><span class="who">${esc(label)}</span><p>${esc(text)}</p></div>
    </div>
  </div>`;
}

function sceneCard(scene, si, nextAct, backAct) {
  const title = L(scene.title);
  return `${top()}
  <main class="scene-intro">
    <div class="scene-n">${GM().emoji} ${String(si + 1).padStart(2, "0")} / ${String(GM().scenes.length).padStart(2, "0")}</div>
    <h1 class="title" data-scr="${esc(title)}">${esc(title)}</h1>
    <p class="tag">${esc(L(scene.sub))}</p>
    <div class="row">
      ${backAct ? `<button class="btn ghost" data-act="${backAct}">${t().back}</button>` : ""}
      <button class="btn primary" data-act="${nextAct}">${t().enter}</button>
    </div>
  </main>`;
}

// ---------- экрандар ----------
const screens = {
  home() {
    bg.setScene("tree");
    const days = daysTogether(S.date);
    const list = [...Object.values(GAMES), ...(S.customDef ? [gameById("custom")] : [])];
    const cards = list.map((g, k) => {
      const n = countDone(g.id), total = g.questions.length;
      const st = S.games[g.id];
      const full = n === total;
      const btn = full && st?.partnerCode ? t().openBtn : full ? t().doneBtn : n ? t().contBtn : t().startBtn;
      return `
      <button class="game glass ${g.custom ? "mine" : ""}" data-act="open" data-g="${g.id}" style="--k:${k}">
        <span class="gicon">${g.emoji}</span>
        <span class="gbody">
          <b>${esc(L(g.title))}</b>
          <small>${esc(L(g.desc))}</small>
          <span class="gmeta">${t().qCount(total)} · ${t().mins(Math.max(5, Math.round(total * 1.2)))}${st?.partnerCode ? " · 💌" : ""}</span>
          <span class="gbar"><i style="width:${(n / total) * 100}%"></i></span>
        </span>
        <span class="gbtn">${btn} ›</span>
      </button>`;
    }).join("");
    return `${top()}
    <main class="center home">
      <section class="hero">
        <h1 class="title" data-scr="LoveGames">LoveGames</h1>
        <p class="tag">${t().tagline}</p>
      </section>
      ${notice ? `<p class="note glass">${t().gotCode}</p>` : ""}
      ${S.me ? `
        <div class="couple glass">
          <span class="cnames">${esc(S.me)} <b class="beat">♥</b> ${esc(S.partner)}</span>
          ${days ? `<span class="cdays">${days} ${t().days}</span>` : ""}
          <button class="mini" data-act="setup">${t().edit}</button>
        </div>` : `<p class="intro glass">${t().intro}</p>`}
      <div class="sec-h">${t().gamesLbl}</div>
      <div class="games">${cards}</div>
      <button class="game glass build" data-act="build">
        <span class="gicon">➕</span>
        <span class="gbody">
          <b>${S.customDef ? t().editGame : t().buildTitle}</b>
          <small>${t().buildDesc}</small>
        </span>
        <span class="sticker">${t().newSticker}</span>
      </button>
      <p class="fine">🔒 ${t().privacy}</p>
    </main>`;
  },

  setup() {
    bg.setScene("city");
    return `${top()}
    <main>
      <div class="card glass">
        <h2 class="h" data-scr="${esc(t().couple)}">${esc(t().couple)}</h2>
        <label>${t().myName}<input id="me" maxlength="24" value="${esc(S.me)}" autocomplete="off"></label>
        <label>${t().partnerName}<input id="partner" maxlength="24" value="${esc(S.partner)}" autocomplete="off"></label>
        <label>${t().metDate}<input id="date" type="date" value="${esc(S.date)}"></label>
        <button class="btn primary" data-act="saveSetup">${t().go}</button>
        <button class="btn ghost" data-act="home">${t().back}</button>
      </div>
    </main>`;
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
      ? `<div class="sec"><div class="lbl">👤 ${t().you}</div>${inputFor(q, v?.s, "s")}</div>
         <div class="sec"><div class="lbl">${t().guessQ(esc(S.partner))}</div>${inputFor(q, v?.g, "g")}</div>`
      : inputFor(q, v, "");
    return `${top()}
    <main>
      ${progress(G().qi, QS().length)}
      <div class="card glass q">
        <div class="chip">${esc(L(q.scene.title))}${q.scene.time ? ` · ${q.scene.time}` : ""}</div>
        ${storyHtml(q, S.me, S.partner)}
        <h2 class="qtext">${esc(L(q))}</h2>
        ${body}
        <div class="row">
          <button class="btn ghost" data-act="prevQ">${t().back}</button>
          <button class="btn primary" data-act="nextQ" ${answered(v) ? "" : "disabled"}>${t().next}</button>
        </div>
      </div>
    </main>`;
  },

  done() {
    bg.setScene("tree");
    const code = encode(myPayload());
    return `${top()}
    <main>
      <div class="card glass">
        <div class="chip">${GM().emoji} ${esc(L(GM().title))}</div>
        <h2 class="h" data-scr="${esc(t().doneTitle)}">${esc(t().doneTitle)}</h2>
        <p>${t().doneText}</p>
        <label>${t().yourCode}<textarea class="code" readonly rows="3">${code}</textarea></label>
        <div class="row">
          <button class="btn ghost" data-act="copy">${t().copy}</button>
          <button class="btn primary" data-act="share">${t().share}</button>
        </div>
        <label>${t().partnerCode}<textarea id="pc" class="code" rows="3" placeholder="${t().pastePh}">${esc(G().partnerCode)}</textarea></label>
        <p class="err" id="err"></p>
        <button class="btn primary big" data-act="together">${t().openTogether}</button>
        <button class="btn ghost" data-act="editAnswers">${t().back}</button>
      </div>
    </main>`;
  },

  ready() {
    bg.setScene("home");
    const p = partnerData();
    const days = daysTogether(S.date || p.date);
    return `${top()}
    <main class="center">
      <div class="card glass">
        <div class="chip">${GM().emoji} ${esc(L(GM().title))}</div>
        <div class="names"><span>${esc(S.me)}</span><b class="beat">♥</b><span>${esc(p.me)}</span></div>
        ${days ? `<div class="days"><b data-count="${days}">0</b> ${t().days}</div>` : ""}
        <h2 class="h" data-scr="${esc(t().readyTitle)}">${esc(t().readyTitle)}</h2>
        <p>${t().readyText}</p>
        <button class="btn primary big" data-act="rStart">${t().reveal} ✨</button>
      </div>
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
      const dir = (key, guesser, owner, gv, rv, i) => {
        const v = pt?.[key];
        let verdict = "";
        if (open) {
          verdict = v === undefined
            ? `<div class="row two">
                 <button class="btn ghost" data-act="judge" data-dir="${key}" data-v="0">${t().wrong}</button>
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
            ${flip(t().guessLbl(guesser), show(q, gv?.g), open, i)}
            ${flip(t().realLbl(owner), show(q, rv?.s), open, i + 1)}
          </div>
          ${verdict}
        </div>`;
      };
      body = dir("ab", S.me, p.me, a, b, 0) + dir("ba", p.me, S.me, b, a, 2);
      complete = pt && pt.ab !== undefined && pt.ba !== undefined;
    } else {
      let verdict = "";
      if (open) {
        const hint = typeof a === "string" && typeof b === "string" && similarity(a, b) >= 0.5
          ? `<p class="ai-hint">${t().aiSame}</p>` : "";
        verdict = pt === undefined
          ? `${hint}<p class="judge">${t().judge}</p>
             <div class="row three">
               <button class="btn ghost" data-act="judge" data-v="0">${t().no}</button>
               <button class="btn ghost" data-act="judge" data-v="5">${t().half}</button>
               <button class="btn primary" data-act="judge" data-v="10">${t().yes}</button>
             </div>`
          : `<p class="verdict ${pt ? "ok" : "no"}">${pt ? t().match : t().diff}</p>`;
      }
      body = `<div class="pair">
          ${flip(S.me, show(q, a, S), open, 0)}
          ${flip(p.me, show(q, b, p), open, 1)}
        </div>${verdict}`;
      complete = pt !== undefined;
    }

    return `${top()}
    <main>
      ${progress(G().rv.qi, QS().length)}
      <div class="card glass q">
        <div class="chip">${esc(L(q.scene.title))}${q.scene.time ? ` · ${q.scene.time}` : ""}</div>
        ${storyHtml(q, S.me, p.me)}
        <h2 class="qtext">${esc(L(q))}</h2>
        ${open && ensureRqClips().cat ? `<div class="ai-chip">${ensureRqClips().cat.emoji} ${esc(L(ensureRqClips().cat.label))}</div>` : ""}
        ${body}
        ${!open ? `<button class="btn primary big" data-act="rOpen">${t().reveal}</button>` : ""}
        ${open && complete ? `<button class="btn primary" data-act="rNext">${t().next} →</button>` : ""}
      </div>
    </main>`;
  },

  result() {
    bg.setScene("tree");
    const p = partnerData();
    const pts = G().rv.pts;
    const max = QS().length * 10;
    let pct, extra = "", sub = "", tiers;
    if (isGuess()) {
      const ab = QS().reduce((s, q) => s + (pts[q.id]?.ab || 0), 0);
      const ba = QS().reduce((s, q) => s + (pts[q.id]?.ba || 0), 0);
      pct = Math.round(((ab + ba) / (2 * max)) * 100);
      const bar = (from, to, v) => {
        const pc = Math.round((v / max) * 100);
        return `<div class="bar"><span>${esc(from)} → ${esc(to)}</span><div><i style="width:${pc}%"></i></div><b>${pc}%</b></div>`;
      };
      extra = `<div class="bars"><div class="lbl">${t().whoKnows}</div>${bar(S.me, p.me, ab)}${bar(p.me, S.me, ba)}</div>`;
      tiers = t().knowTiers;
    } else {
      const total = QS().reduce((s, q) => s + (pts[q.id] || 0), 0);
      pct = Math.round((total / max) * 100);
      sub = `<div class="fine">${total} / ${max} ${t().points}</div>`;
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
    const phil = philosopher(p);
    return `${top()}
    <main class="center">
      <div class="card glass">
        <div class="chip">${GM().emoji} ${t().result}</div>
        <div class="names"><span>${esc(S.me)}</span><b class="beat">♥</b><span>${esc(p.me)}</span></div>
        <div class="score"><b data-count="${pct}">0</b>%</div>
        ${sub}
        <h2 class="h" data-scr="${esc(title)}">${esc(title)}</h2>
        <p>${text}</p>
        ${extra}
        <div class="winner">${esc(w.line)}</div>
        ${phil ? `<p class="fine">${esc(phil)}</p>` : ""}
        <button class="btn primary big" data-act="toWish">${t().wishBtn}</button>
        <button class="btn ghost" data-act="story">${t().storyBtn}</button>
        <button class="btn ghost" data-act="rStart">${t().again}</button>
        <button class="btn ghost" data-act="home">${t().chooseGame}</button>
        <button class="btn ghost" data-act="reset">${t().reset}</button>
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
    return `${top()}
    <main class="center">
      <div class="card glass">
        <div class="chip">${GM().emoji} ${esc(w.line)}</div>
        ${body}
        <button class="btn ghost" data-act="toResult">${t().toResult}</button>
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
    return `${top()}
    <main>
      <div class="card glass">
        <h2 class="h" data-scr="${esc(t().buildTitle)}">${esc(t().buildTitle)}</h2>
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
        <button class="btn ghost" data-act="home">${t().back}</button>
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
  lang() { S.lang = S.lang === "kk" ? "ru" : "kk"; save(); render(); },
  setup() { afterSetup = null; go("setup"); },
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
    const ta = $(".code");
    try { await navigator.clipboard.writeText(ta.value); } catch { ta.select(); document.execCommand("copy"); }
    el.textContent = t().copied;
  },
  async share() {
    const url = `${location.origin}${location.pathname}#c=${encode(myPayload())}`;
    if (navigator.share) {
      try { await navigator.share({ title: "LoveGames", text: t().shareText, url }); } catch {}
    } else {
      try { await navigator.clipboard.writeText(`${t().shareText} ${url}`); } catch {}
      $('[data-act="copy"]').textContent = t().copied;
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
      setTimeout(() => { heartsAt($(".score")); setTimeout(() => heartsAt($(".score")), 500); }, 300);
      return;
    }
    G().rv.qi++;
    go(QS()[G().rv.qi].first ? "rScene" : "rq");
  },
  mute(el) {
    S.muted = !S.muted;
    setMuted(S.muted);
    save();
    el.textContent = S.muted ? "🔇" : "🔊";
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
