// ASCII фон: Blender суретін әріптерге айналдырады + қар + жүрекшелер.
// Сурет телефон экранына қарай ұяшықтарға (cols × rows) бөлінеді,
// әр ұяшықтың жарықтығына қарай символ таңдалады.

const RAMP = " .`:-~=+*cox%#&@";
const BG = "#04060e";
const BASE = import.meta.env.BASE_URL;

export class AsciiBg {
  constructor(canvas, fxCanvas) {
    this.c = canvas;
    this.ctx = canvas.getContext("2d");
    this.fxc = fxCanvas; // жүрекшелер карталардың үстінде ұшсын
    this.fxctx = fxCanvas.getContext("2d");
    this.bg = document.createElement("canvas"); // дайын фонның кэші
    this.cells = [];
    this.bright = [];
    this.snow = [];
    this.fx = [];
    this.imgs = {};
    this.trans = 0; // ауысу анимациясының басталған уақыты
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    addEventListener("resize", () => this.resize());
    this.resize();
    this.last = 0;
    const loop = (t) => {
      requestAnimationFrame(loop);
      if (document.hidden || t - this.last < 33) return; // ~30 fps
      this.last = t;
      this.frame(t);
    };
    requestAnimationFrame(loop);
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = innerWidth;
    this.h = innerHeight;
    this.fs = this.w < 520 ? 10 : 12; // шрифт өлшемі
    this.cw = this.fs * 0.62;
    this.ch = this.fs * 1.08;
    this.cols = Math.ceil(this.w / this.cw);
    this.rows = Math.ceil(this.h / this.ch);
    for (const cv of [this.c, this.bg, this.fxc]) {
      cv.width = this.w * dpr;
      cv.height = this.h * dpr;
    }
    for (const cv of [this.c, this.fxc]) {
      cv.style.width = this.w + "px";
      cv.style.height = this.h + "px";
    }
    this.dpr = dpr;
    this.font = `${this.fs}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    this.initSnow();
    if (this.img) this.build();
  }

  load(name) {
    if (!this.imgs[name]) {
      this.imgs[name] = new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = `${BASE}scenes/${name}.webp`;
      });
    }
    return this.imgs[name];
  }

  // Келесі сценаларды алдын ала жүктеп қою
  preload(names) {
    names.forEach((n) => this.load(n).catch(() => {}));
  }

  async setScene(name) {
    if (name === this.name) return;
    this.name = name;
    try {
      const img = await this.load(name);
      if (this.name !== name) return;
      this.img = img;
      this.build();
      this.trans = performance.now();
    } catch (e) {
      console.warn("scene load failed", name, e);
    }
  }

  // Суретті ұяшықтарға бөліп, әр ұяшыққа символ мен түс береді
  build() {
    const { cols, rows, cw, ch, w, h, img } = this;
    const off = document.createElement("canvas");
    off.width = cols;
    off.height = rows;
    const o = off.getContext("2d", { willReadFrequently: true });
    const s = Math.max(w / img.width, h / img.height); // "cover"
    const dw = img.width * s, dh = img.height * s;
    // суретті сәл жоғары көтереміз: жұп картаның үстінде көрінсін
    const dy = (h - dh) / 2 - h * 0.17;
    o.drawImage(img, (w - dw) / 2 / cw, dy / ch, dw / cw, dh / ch);
    const d = o.getImageData(0, 0, cols, rows).data;
    this.cells = [];
    this.bright = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        let r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        // жердегі қар (сұрғылт, төменгі жарты) — күңгірт әрі сирек, мәтінге кедергі болмасын
        const grey = Math.max(r, g, b) - Math.min(r, g, b) < 34 && lum < 0.8 && y > rows * 0.45;
        const l = Math.pow(lum, 0.75) * (grey ? 0.5 : 1);
        const chr = RAMP[Math.min(RAMP.length - 1, Math.floor(l * RAMP.length))];
        if (chr === " ") continue;
        // түсті қанықтыру + жылы реңк
        const m = (r + g + b) / 3;
        r = m + (r - m) * 1.7; g = m + (g - m) * 1.7; b = m + (b - m) * 1.7;
        const k = (1.25 + (1 - lum) * 0.9) * (grey ? 0.55 : 1);
        r = r * k + 18; g = g * k + 8; b = b * k + 4;
        if (lum > 0.8) { r = 255; g = Math.min(g, 228); b = Math.min(b, 170); } // ақ шамдар → алтын
        const col = `rgb(${clamp(r)},${clamp(g)},${clamp(b)})`;
        const cell = { x, y, chr, col, lum };
        this.cells.push(cell);
        if (lum > 0.72 && y < rows * 0.75) this.bright.push(cell);
      }
    }
    this.paint(this.bg.getContext("2d"), 1);
  }

  paint(ctx, progress, t = 0) {
    const { cw, ch, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.font = this.font;
    ctx.textBaseline = "top";
    for (const c of this.cells) {
      const hsh = hash(c.x, c.y);
      if (progress < 1) {
        // ауысу кезінде: әріптер кездейсоқ "шашылып" барып орнына келеді
        const reveal = progress * 1.6 - (c.y / this.rows) * 0.6;
        if (hsh > reveal) {
          if (hsh - reveal < 0.25) {
            ctx.fillStyle = "rgba(255,200,120,.55)";
            ctx.fillText(RAMP[(Math.random() * RAMP.length) | 0], c.x * cw, c.y * ch);
          }
          continue;
        }
      }
      ctx.fillStyle = c.col;
      ctx.fillText(c.chr, c.x * cw, c.y * ch);
    }
  }

  initSnow() {
    const n = this.reduced ? 0 : Math.round(this.cols * 1.1);
    this.snow = Array.from({ length: n }, () => this.flake(true));
  }

  flake(anyY) {
    return {
      x: Math.random() * this.w,
      y: anyY ? Math.random() * this.h : -10,
      vy: 0.6 + Math.random() * 1.4,
      ph: Math.random() * 6.28,
      chr: Math.random() < 0.6 ? "." : Math.random() < 0.6 ? "*" : "+",
      a: 0.35 + Math.random() * 0.6,
    };
  }

  // Жүрекшелер жарылысы (сәйкес келгенде)
  burst(x, y, n = 26, chars = "♥♥♥*+") {
    if (this.reduced) n = 6;
    const cols = ["#ff3b5c", "#ffcf5a", "#ff7a8a", "#fff1c4"];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 5;
      this.fx.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 3,
        life: 1, chr: chars[(Math.random() * chars.length) | 0],
        col: cols[(Math.random() * cols.length) | 0], size: 14 + Math.random() * 14,
      });
    }
  }

  frame(t) {
    const ctx = this.ctx;
    const { dpr, cw, ch } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const p = Math.min(1, (t - this.trans) / 1100);
    if (this.cells.length && p < 1) this.paint(ctx, easeOut(p), t);
    else ctx.drawImage(this.bg, 0, 0);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = this.font;
    ctx.textBaseline = "top";

    // жыпылықтаған шамдар
    if (!this.reduced && p >= 1) {
      for (let i = 0; i < 6 && this.bright.length; i++) {
        const c = this.bright[(Math.random() * this.bright.length) | 0];
        ctx.fillStyle = BG;
        ctx.fillRect(c.x * cw, c.y * ch, cw, ch);
        ctx.fillStyle = Math.random() < 0.5 ? "#ffe9a8" : "#ff6b7d";
        ctx.fillText(Math.random() < 0.5 ? "*" : "+", c.x * cw, c.y * ch);
      }
    }

    // қар
    ctx.fillStyle = "#eaf1ff";
    for (const f of this.snow) {
      f.y += f.vy;
      f.x += Math.sin(t / 900 + f.ph) * 0.4;
      if (f.y > this.h) Object.assign(f, this.flake(false));
      ctx.globalAlpha = f.a;
      ctx.fillText(f.chr, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    // жүрекшелер (жоғарғы қабатта)
    const f = this.fxctx;
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.clearRect(0, 0, this.fxc.width, this.fxc.height);
    f.setTransform(dpr, 0, 0, dpr, 0, 0);
    f.textBaseline = "middle";
    for (const e of this.fx) {
      e.x += e.vx; e.y += e.vy; e.vy += 0.18; e.vx *= 0.985; e.life -= 0.018;
      f.globalAlpha = Math.max(0, e.life);
      f.fillStyle = e.col;
      f.font = `${e.size}px ui-monospace, Menlo, monospace`;
      f.fillText(e.chr, e.x, e.y);
    }
    f.globalAlpha = 1;
    this.fx = this.fx.filter((e) => e.life > 0);
  }
}

const clamp = (v) => Math.max(0, Math.min(255, v | 0));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Мәтінді "ASCII шашыраумен" шығару (тақырыптар үшін)
export function scramble(el, text, ms = 700) {
  if (!el) return;
  const chars = "!<>-_\\/[]{}=+*^?#@%&";
  const start = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - start) / ms);
    const n = Math.floor(p * text.length);
    let out = text.slice(0, n);
    for (let i = n; i < text.length; i++)
      out += text[i] === " " ? " " : chars[(Math.random() * chars.length) | 0];
    el.textContent = out;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
