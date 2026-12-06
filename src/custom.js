// «Өз ойыныңды жаса»: адам жазған сұрақтар → кәдімгі ойын объектісі.
// Сұрақтар кодтың ішіне салынады (def), сондықтан серігі сол сұрақтарды көреді.
import { flat } from "./content.js";
import { CLIPS } from "./memes.js";

const MAX_Q = 15;
const BGS = ["market", "mountain", "city", "home", "tree"];
const LOC = {
  market: { kk: "Қысқы базар", ru: "Зимняя ярмарка" },
  mountain: { kk: "Тау", ru: "Горы" },
  city: { kk: "Түнгі қала", ru: "Ночной город" },
  home: { kk: "Үй", ru: "Дом" },
  tree: { kk: "Шыршаның жаны", ru: "У ёлки" },
};

const str = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

// Кез келген (тіпті бөтен) объектіні қауіпсіз, таза анықтамаға айналдырады
export function sanitizeDef(d) {
  if (!d || typeof d !== "object") return null;
  const mode = d.mode === "guess" ? "guess" : "same";
  const qs = (Array.isArray(d.qs) ? d.qs : []).slice(0, MAX_Q).map((q) => {
    let type = ["text", "choice", "who"].includes(q?.type) ? q.type : "text";
    if (mode === "guess" && type === "who") type = "text";
    const out = { type, t: str(q?.t, 120) };
    if (type === "choice")
      out.o = (Array.isArray(q.o) ? q.o : []).map((o) => str(o, 40)).filter(Boolean).slice(0, 4);
    // адам өзі таңдаған мемдер (тек кітапханадағы атаулар)
    const m = {};
    for (const k of ["ok", "no"]) if (typeof q?.m?.[k] === "string" && CLIPS[q.m[k]]) m[k] = q.m[k];
    if (m.ok || m.no) out.m = m;
    return out;
  }).filter((q) => q.t && (q.type !== "choice" || q.o.length >= 2));
  if (!qs.length) return null;
  return { title: str(d.title, 40) || "Біздің ойын", mode, qs };
}

let memo = { key: "", game: null };
// Анықтамадан ойын: 3 сұрақтан бір сцена, фон кезекпен ауысады
export function defToGame(def) {
  if (!def) return null;
  const key = JSON.stringify(def);
  if (memo.key === key) return memo.game;
  const scenes = [];
  def.qs.forEach((q, i) => {
    const si = Math.floor(i / 3);
    if (!scenes[si]) {
      const id = BGS[si % BGS.length];
      scenes[si] = { id, title: LOC[id], sub: { kk: def.title, ru: def.title }, qs: [] };
    }
    const item = { id: "c" + (i + 1), type: q.type, kk: q.t, ru: q.t };
    if (q.type === "choice") item.opts = { kk: q.o, ru: q.o };
    if (q.m) item.m = q.m;
    scenes[si].qs.push(item);
  });
  const game = {
    id: "custom", mode: def.mode, emoji: "🛠️", custom: true, scenes, questions: flat(scenes),
    title: { kk: def.title, ru: def.title },
    desc: { kk: `Өз ойындарың · ${def.qs.length} сұрақ`, ru: `Ваша игра · ${def.qs.length} вопросов` },
  };
  memo = { key, game };
  return game;
}
