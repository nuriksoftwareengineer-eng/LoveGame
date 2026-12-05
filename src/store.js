// Сақтау (тек осы құрылғыда) және жауаптарды КОДқа айналдыру.

const KEY = "lovegames.v2";
const OLD_KEY = "lovegames.story.v1"; // бірінші нұсқа (тек «Біздің тарих»)

export function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) return s;
    // ескі сақталғанды жаңа құрылымға көшіру
    const o = JSON.parse(localStorage.getItem(OLD_KEY));
    if (o) {
      const { lang, me, partner, date, ans, qi, partnerCode, rv } = o;
      return { lang, me, partner, date, games: { story: { ans, qi, partnerCode, rv } } };
    }
  } catch {}
  return null;
}

export function saveState(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export function clearState() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(OLD_KEY);
  } catch {}
}

// JSON → UTF-8 → base64url. "LG1." — нұсқа белгісі.
export function encode(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return "LG1." + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Кодты (немесе ішінде коды бар сілтемені) қайта объектіге айналдырады
export function decode(text) {
  const m = String(text || "").match(/LG1\.[A-Za-z0-9_-]+/);
  if (!m) return null;
  try {
    let b = m[0].slice(4).replace(/-/g, "+").replace(/_/g, "/");
    while (b.length % 4) b += "=";
    const bin = atob(b);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const obj = JSON.parse(new TextDecoder().decode(bytes));
    if (obj && typeof obj.g === "string" && obj.a && typeof obj.a === "object") return obj;
  } catch {}
  return null;
}
