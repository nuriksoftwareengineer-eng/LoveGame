// LoveGames — барлық экрандар мен ойын логикасы.
// Ойындар content.js ішіндегі GAMES-тен алынады. Екі режим бар:
//   same  — «Біздің тарих»: екеуінің жауабы бір-бірімен салыстырылады
//   guess — «Мені қаншалықты білесің»: әркімнің болжамы серігінің шын жауабымен салыстырылады
import "./style.css";
import { AsciiBg, scramble } from "./ascii.js";
import { GAMES, T } from "./content.js";
import { loadState, saveState, encode, decode } from "./store.js";

const app = document.getElementById("app");
const bg = new AsciiBg(document.getElementById("bg"), document.getElementById("fx"));
bg.preload(["tree", "city", "market", "home", "mountain"]);

const freshGame = () => ({ ans: {}, qi: 0, partnerCode: "", rv: { qi: 0, open: false, pts: {} } });
let S = { lang: "kk", me: "", partner: "", date: "", cur: "story", games: {}, ...(loadState() || {}) };
if (!GAMES[S.cur]) S.cur = "story";
let screen = "home";
let afterSetup = null; // профильден кейін ашылатын ойын
let notice = "";

// ---------- көмекшілер ----------
const G = () => (S.games[S.cur] ||= freshGame()); // ағымдағы ойынның сақталған күйі
const GM = () => GAMES[S.cur]; // ағымдағы ойынның мазмұны
const QS = () => GM().questions;
const isGuess = () => GM().mode === "guess";
const t = () => T[S.lang];
const L = (o) => (o && typeof o === "object" ? o[S.lang] : o);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const filled = (x) => x !== undefined && x !== null && String(x).trim() !== "";
const $ = (s) => app.querySelector(s);
const save = () => saveState(S);
const go = (s) => { screen = s; save(); render(); };

function answered(v, mode = GM().mode) {
  return mode === "guess" ? !!v && filled(v.s) && filled(v.g) : filled(v);
}
const countDone = (gid) => {
  const g = S.games[gid];
  if (!g) return 0;
  return GAMES[gid].questions.filter((q) => answered(g.ans[q.id], GAMES[gid].mode)).length;
};
const isDone = () => QS().every((q) => answered(G().ans[q.id]));
const myPayload = () => ({ v: 1, g: S.cur, me: S.me, partner: S.partner, date: S.date, a: G().ans });
const partnerData = () => {
  const p = decode(G().partnerCode);
  return p && p.g === S.cur ? p : null;
};

// Сілтеме арқылы келген код: …/#c=LG1.xxxx  (hash серверге жіберілмейді)
{
  const p = decode(location.hash);
  if (p && GAMES[p.g]) {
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
    <button class="lang" data-act="lang">${S.lang === "kk" ? "РУС" : "ҚАЗ"}</button>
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
  return `<div class="opts">${opts.map(([val, label]) =>
    `<button class="opt ${v === val ? "on" : ""}" data-act="pick" data-f="${f}" data-v="${val}">${label}</button>`).join("")}</div>`;
}

// Жауапты көрсетуге дайындау (who → есім, choice → нұсқа мәтіні)
function show(q, v, who) {
  if (!filled(v)) return "—";
  if (q.type === "who") return v === "me" ? who.me : who.partner;
  if (q.type === "choice") return L(q.opts)[v] ?? "—";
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
    const cards = Object.values(GAMES).map((g) => {
      const n = countDone(g.id), total = g.questions.length;
      const status = n === 0 ? t().notStarted : n === total ? t().filled : `${n} / ${total}`;
      const mail = S.games[g.id]?.partnerCode ? " · 💌" : "";
      return `
      <button class="game glass" data-act="open" data-g="${g.id}">
        <span class="emoji">${g.emoji}</span>
        <span class="gbody">
          <b>${esc(L(g.title))}</b>
          <small>${esc(L(g.desc))}</small>
          <em>${status}${mail}</em>
        </span>
      </button>`;
    }).join("");
    return `${top()}
    <main class="center">
      <h1 class="title" data-scr="LoveGames">LoveGames</h1>
      <p class="tag">${t().tagline}</p>
      ${notice ? `<p class="note glass">${t().gotCode}</p>` : ""}
      ${S.me ? `
        <div class="couple glass">
          <span>${esc(S.me)} <b class="beat">♥</b> ${esc(S.partner)}${days ? ` · <i>${days} ${t().days}</i>` : ""}</span>
          <button class="mini" data-act="setup">${t().edit}</button>
        </div>` : `<p class="intro">${t().intro}</p>`}
      <div class="games">${cards}</div>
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
        verdict = pt === undefined
          ? `<p class="judge">${t().judge}</p>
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
        <button class="btn primary" data-act="rStart">${t().again}</button>
        <button class="btn ghost" data-act="home">${t().chooseGame}</button>
        <button class="btn ghost" data-act="reset">${t().reset}</button>
      </div>
    </main>`;
  },
};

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
  },
  nextQ() {
    const q = QS()[G().qi];
    const v = G().ans[q.id];
    if (!answered(v)) return;
    // мәтінді тазалау
    if (q.type === "text") G().ans[q.id] = isGuess() ? { s: v.s.trim(), g: v.g.trim() } : v.trim();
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
    if (p.g !== S.cur) { err.textContent = t().wrongGame(L(GAMES[p.g]?.title) || "?"); return; }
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
    if (isGuess()) {
      if (q.type !== "text") {
        G().rv.pts[q.id] = { ab: a?.g === b?.s ? 10 : 0, ba: b?.g === a?.s ? 10 : 0 };
        hit = G().rv.pts[q.id].ab || G().rv.pts[q.id].ba;
      }
    } else if (q.type === "choice") {
      G().rv.pts[q.id] = a === b ? 10 : 0;
      hit = a === b;
    } else if (q.type === "who") {
      const ok = a && b && a !== b; // "мен" ↔ "серігім" = бір адам
      G().rv.pts[q.id] = ok ? 10 : 0;
      hit = ok;
    }
    save();
    render();
    if (hit) setTimeout(() => heartsAt($(".pair")), 650);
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
  },
  rNext() {
    G().rv.open = false;
    if (G().rv.qi === QS().length - 1) {
      go("result");
      setTimeout(() => { heartsAt($(".score")); setTimeout(() => heartsAt($(".score")), 500); }, 300);
      return;
    }
    G().rv.qi++;
    go(QS()[G().rv.qi].first ? "rScene" : "rq");
  },
};

app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  actions[el.dataset.act]?.(el);
});

// Мәтін жазған сайын сақтаймыз (бет жаңарса да жоғалмайды)
app.addEventListener("input", (e) => {
  if (e.target.matches("textarea.txt")) setVal(e.target.dataset.f, e.target.value);
});

function render() {
  // Серіктес коды жоқ болса, ашу экрандарына кіргізбейміз
  if (["ready", "rScene", "rq", "result"].includes(screen) && !partnerData()) screen = "done";
  app.innerHTML = screens[screen]();
  document.documentElement.lang = S.lang;
  app.querySelectorAll("[data-scr]").forEach((el) => scramble(el, el.dataset.scr));
  app.querySelectorAll("[data-count]").forEach(countUp);
  app.querySelectorAll("[data-type]").forEach(typeOut);
  window.scrollTo(0, 0);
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
