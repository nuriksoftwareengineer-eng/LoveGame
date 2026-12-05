// Нәтиже карточкасы (Instagram Story, 1080×1920 PNG).
// Фон ретінде қазіргі ASCII суреті алынады, үстіне мәтін жазылады.

export async function storyCard({ names, pct, title, game, line, url, bgCanvas }) {
  const W = 1080, H = 1920;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d");

  x.fillStyle = "#04060e";
  x.fillRect(0, 0, W, H);
  if (bgCanvas) {
    // ASCII фонды "cover" етіп саламыз
    const s = Math.max(W / bgCanvas.width, H / bgCanvas.height);
    const dw = bgCanvas.width * s, dh = bgCanvas.height * s;
    x.globalAlpha = 0.85;
    x.drawImage(bgCanvas, (W - dw) / 2, (H - dh) / 2, dw, dh);
    x.globalAlpha = 1;
  }
  // ортасын қараңғылау — мәтін оқылсын
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "rgba(4,6,14,.2)");
  g.addColorStop(0.35, "rgba(4,6,14,.75)");
  g.addColorStop(0.75, "rgba(4,6,14,.75)");
  g.addColorStop(1, "rgba(4,6,14,.3)");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);

  const sans = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  const mono = "ui-monospace, Menlo, monospace";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.shadowColor = "rgba(0,0,0,.7)";
  x.shadowBlur = 18;

  x.fillStyle = "#ffcf5a";
  x.font = `600 44px ${mono}`;
  x.fillText("LoveGames ♥", W / 2, 260);

  x.fillStyle = "#fff4e0";
  x.font = `500 46px ${sans}`;
  x.fillText(game, W / 2, 360);

  x.font = `700 78px ${sans}`;
  fit(x, names, W - 120, 78, sans);
  x.fillText(names, W / 2, 640);

  x.fillStyle = "#ff3b5c";
  x.font = `800 300px ${sans}`;
  x.fillText(`${pct}%`, W / 2, 920);

  x.fillStyle = "#ffcf5a";
  fit(x, title, W - 120, 72, sans, 700);
  x.fillText(title, W / 2, 1180);

  if (line) {
    x.fillStyle = "#fff4e0";
    fit(x, line, W - 140, 48, sans, 500);
    x.fillText(line, W / 2, 1290);
  }

  x.fillStyle = "rgba(255,244,224,.75)";
  x.font = `400 36px ${mono}`;
  x.fillText("❄ * ♥ * ❄", W / 2, 1560);
  x.font = `500 34px ${sans}`;
  x.fillText(url.replace(/^https?:\/\//, "").replace(/\/$/, ""), W / 2, 1640);

  const blob = await new Promise((r) => c.toBlob(r, "image/png"));
  const file = new File([blob], "lovegames.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "LoveGames" }); return "shared"; }
    catch (e) { if (e.name === "AbortError") return "cancel"; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "lovegames.png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return "saved";
}

// Ұзын мәтін сыйсын: шрифтті кішірейтеміз
function fit(x, text, maxW, size, family, weight = 700) {
  let s = size;
  do x.font = `${weight} ${s}px ${family}`;
  while (x.measureText(text).width > maxW && (s -= 4) > 24);
}
