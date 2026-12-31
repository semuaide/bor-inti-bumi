import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "./styles.css";
import { BOOKS, LEVELS, RELICS, UPGRADES, upgradePrice, type UpgradeId } from "./game/defs";
import { Sim } from "./game/sim";
import { World } from "./render/world";
import { Sound } from "./core/audio";
import { SaveStore, levelRec } from "./core/save";
import { claimRun, grantCard, grantFullBook, pickCardBook } from "./core/rewards";
import { helpMul, recordRun } from "./core/adaptive";
import { fmt } from "./core/format";

const ui = document.getElementById("ui")!;
const canvas = document.getElementById("game") as HTMLCanvasElement;
const store = new SaveStore();
const sound = new Sound();
let world: World;
try {
  world = new World(canvas);
} catch {
  ui.innerHTML = `<div class="screen dim"><div class="panel"><h2>Grafis 3D tidak tersedia</h2><p class="muted">Peramban ini tidak dapat menjalankan WebGL. Coba muat ulang atau aktifkan akselerasi perangkat keras.</p><button class="go" onclick="location.reload()">Muat ulang</button></div></div>`;
  throw new Error("WebGL");
}

canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  store.save();
  ui.innerHTML = `<div class="screen dim"><div class="panel"><h2>Tampilan 3D terhenti</h2><p class="muted">Progresmu sudah tersimpan.</p><button class="go" onclick="location.reload()">Muat ulang</button></div></div>`;
});

type Screen = "menu" | "levels" | "shop" | "books" | "settings" | "play" | "pause" | "win" | "lose" | "reader";
let screen: Screen = "menu";
let sim: Sim | null = null;
let levelId = 1;
let readerId = "";
let readerBack: Screen = "books";
let toast = "";
let toastT = 0;
let hint = "";
let hintT = 0;
let hurtT = 0;
let shopFromPlay = false;
let last = performance.now();
let acc = 0;
let joyId: number | null = null;
let joyX = 0;
let joyY = 0;
let joyRelease: (() => void) | null = null;
const keys = new Set<string>();

function book(id: string) {
  return BOOKS.find((b) => b.id === id)!;
}
function cover(id: string) {
  const b = book(id);
  return `${b.cover}`;
}
function applySettings() {
  const s = store.data.settings;
  sound.musicOn = s.music;
  sound.sfxOn = s.sfx;
  sound.apply();
  world.setQuality(s.quality);
  document.body.classList.toggle("calm", s.reduceMotion);
}
applySettings();

function showToast(text: string) {
  toast = text;
  toastT = 2.2;
}
function showHint(text: string) {
  hint = text;
  hintT = 4.5;
}

function startLevel(id: number) {
  levelId = id;
  const lv = LEVELS[id - 1];
  sim = new Sim(lv, { upgrades: store.data.upgrades, help: helpMul(store.data) });
  prevX = sim.px;
  prevY = sim.py;
  acc = 0;
  world.load(sim);
  void world.loadBoss(id);
  screen = "play";
  shopFromPlay = false;
  showHint("Gerakkan tuas untuk mengebor ke bawah.");
  hintT = 3.2;
  renderUi();
}

function bankNote() {
  if (!sim) return;
  showToast("Kristal tersimpan. Bengkel terbuka.");
  sound.bank();
  store.save();
}

function endRun(win: boolean) {
  if (!sim) return;
  sound.setDrilling(false);
  const runId = sim.runId;
  const progress = Math.min(1, sim.depthM / sim.level.depthM);
  const perf = Math.min(1, (sim.hull / sim.maxHull) * 0.5 + progress * 0.5);
  if (claimRun(store.data, runId)) {
    const adapt = recordRun(store.data, win, progress, perf);
    showToast(adapt.title + ". " + adapt.sub);
    if (win) {
      store.data.currency.coins += sim.banked + sim.cargo + sim.level.rewards.coins;
      const rec = levelRec(store.data, sim.level.id);
      rec.wins++;
      rec.lossStreak = 0;
      let stars = 1;
      if (sim.crystalsGot >= (sim.level.stars[1].value ?? 99)) stars++;
      if (sim.hull >= (sim.level.stars[2].value ?? 0)) stars++;
      rec.stars = Math.max(rec.stars, stars);
      rec.bestScore = Math.max(rec.bestScore, sim.banked + sim.crystalsGot);
      if (!store.data.unlockedLevels.includes(sim.level.id + 1) && sim.level.id < 5) store.data.unlockedLevels.push(sim.level.id + 1);
      grantFullBook(store.data, sim.level.rewards.bookId);
      sound.win();
      screen = "win";
    } else {
      store.data.currency.coins += Math.floor(sim.banked * 0.5);
      const rec = levelRec(store.data, sim.level.id);
      rec.lossStreak++;
      const id = pickCardBook(store.data, BOOKS, [sim.level.rewards.bookId]);
      grantCard(store.data, id);
      readerId = id;
      sound.lose();
      screen = "lose";
    }
    store.save();
  } else {
    screen = win ? "win" : "lose";
  }
  renderUi();
}

function renderUi() {
  const s = store.data;
  if (screen === "play" && sim) {
    const lefty = s.settings.leftHanded ? " lefty" : "";
    const boss = sim.bossAlive && sim.py < sim.worldY(sim.level.layout.cavernRow) + 2;
    ui.innerHTML = `
      <div class="hud">
        <div class="hud-top">
          <div class="pill"><span class="ico flame" aria-hidden="true"></span><span>${fmt(sim.fuel)}</span></div>
          <div class="levelbox"><b>Level ${sim.level.id}</b><span>${fmt(sim.depthM)} m</span></div>
          <div class="pill"><span class="ico gem" aria-hidden="true"></span><span>${fmt(sim.cargo)}</span></div>
        </div>
        <div class="bars"><div class="meter"><span class="ico flame" aria-hidden="true"></span><div class="bar fuel"><i style="width:${(sim.fuel / sim.maxFuel) * 100}%"></i></div></div><div class="meter"><span class="ico hull" aria-hidden="true"></span><div class="bar hull"><i style="width:${(sim.hull / sim.maxHull) * 100}%"></i></div></div></div>
        <button class="pause" id="pauseBtn" aria-label="Jeda">II</button>
        ${boss ? `<div class="bossbar"><b>${sim.level.boss.name}</b><div class="bar hull"><i style="width:${(sim.bossHp / sim.bossMax) * 100}%"></i></div></div>` : ""}
        ${hintT > 0 ? `<div class="hint">${hint}</div>` : ""}
        ${toastT > 0 ? `<div class="toast">${toast}</div>` : ""}
        ${sim.shopReady ? `<button class="shopbtn" id="shopBtn">Bengkel</button>` : ""}
        <div class="joy${lefty}" id="joy"><div class="knob" id="knob"></div></div>
        <button class="bomb${lefty}" id="bombBtn"><span class="bombico" aria-hidden="true"></span><b>Bom</b><small>${sim.bombs}</small></button>
        <div class="hurt" id="hurt" style="opacity:${hurtT}"></div>
      </div>`;
    bindPlay();
    return;
  }
  if (screen === "menu") {
    ui.innerHTML = `<div class="screen dim">
      <div class="brand"><div class="kicker"><i></i>ARKADE 3D GAMES</div><h1>Bor Inti Bumi</h1><p class="tag">Bor lapisan tanah, kumpulkan kristal, dan taklukkan penjaga gua.</p></div>
      <div class="spacer"></div>
      <div class="dock">
        <button class="go" data-a="levels">Mulai mengebor</button>
        <button class="btn" data-a="shop">Bengkel</button>
        <div class="row"><button class="btn" data-a="books">Koleksi buku</button><button class="btn" data-a="settings">Pengaturan</button></div>
        <a class="btn portal" href="https://semuaide.github.io/">Kembali ke Portal</a>
      </div>
    </div>`;
  } else if (screen === "levels") {
    ui.innerHTML = `<div class="screen dim"><div class="panel"><h2>Pilih lapisan</h2><p class="muted">Koin: ${fmt(s.currency.coins)}</p><div class="levelpick">${LEVELS.map((lv) => {
      const open = s.unlockedLevels.includes(lv.id);
      const rec = s.levels[String(lv.id)];
      return `<button data-level="${lv.id}" ${open ? "" : "disabled"}>${lv.id}. ${lv.name}<br><small>${open ? `${fmt(lv.depthM)} m · ${rec?.stars ?? 0} bintang` : "Terkunci"}</small></button>`;
    }).join("")}</div><button class="btn" data-a="menu">Kembali</button></div></div>`;
  } else if (screen === "shop") {
    ui.innerHTML = `<div class="screen dim shopview"><div class="panel shoppanel"><div class="shopscroll"><h2>Bengkel</h2><p class="muted">Koin ${fmt(s.currency.coins)}. Peningkatan langsung terpasang.</p>${UPGRADES.map((u) => {
      const lv = s.upgrades[u.id] ?? 0;
      const price = upgradePrice(u.id, lv);
      const maxed = lv >= u.max;
      return `<div class="up"><div><b>${u.name}</b> · tingkat ${lv}<br><small class="muted">${u.desc}</small></div><button data-buy="${u.id}" ${maxed || s.currency.coins < price ? "disabled" : ""}>${maxed ? "Penuh" : fmt(price)}</button></div>`;
    }).join("")}</div><button class="btn" data-a="${shopFromPlay ? "resume" : "menu"}">${shopFromPlay ? "Lanjut mengebor" : "Kembali"}</button></div></div>`;
  } else if (screen === "books") {
    ui.innerHTML = `<div class="screen dim"><div class="panel"><h2>Koleksi buku</h2><p class="muted">${s.unlockedBookIds.length} buku lengkap · kartu sinopsis tetap bisa dibaca.</p><div class="books">${BOOKS.map((b) => {
      const full = s.unlockedBookIds.includes(b.id);
      const cards = s.synopsisCards[b.id] ?? 0;
      const open = full || cards > 0;
      return `<button class="book" data-book="${b.id}" ${open ? "" : "disabled"}><img src="${cover(b.id)}" alt="Sampul ${b.title}"><b>${b.title}</b><small>${open ? (full ? "Lengkap" : `${cards}/3 kartu`) : "Terkunci"}</small></button>`;
    }).join("")}</div><button class="btn" data-a="menu">Kembali</button></div></div>`;
  } else if (screen === "settings") {
    const st = s.settings;
    ui.innerHTML = `<div class="screen dim"><div class="panel"><h2>Pengaturan</h2>
      <label class="set">Musik <input type="checkbox" data-set="music" ${st.music ? "checked" : ""}></label>
      <label class="set">Suara <input type="checkbox" data-set="sfx" ${st.sfx ? "checked" : ""}></label>
      <label class="set">Getar <input type="checkbox" data-set="vibration" ${st.vibration ? "checked" : ""}></label>
      <label class="set">Mode kidal <input type="checkbox" data-set="leftHanded" ${st.leftHanded ? "checked" : ""}></label>
      <label class="set">Kurangi gerakan <input type="checkbox" data-set="reduceMotion" ${st.reduceMotion ? "checked" : ""}></label>
      <label class="set">Kualitas grafis
        <select data-quality>
          <option value="auto" ${st.quality === "auto" ? "selected" : ""}>Otomatis</option>
          <option value="low" ${st.quality === "low" ? "selected" : ""}>Rendah</option>
          <option value="medium" ${st.quality === "medium" ? "selected" : ""}>Sedang</option>
          <option value="high" ${st.quality === "high" ? "selected" : ""}>Tinggi</option>
        </select>
      </label>
      <button class="btn" data-a="menu">Kembali</button></div></div>`;
  } else if (screen === "pause") {
    ui.innerHTML = `<div class="screen dim"><div class="panel"><h2>Jeda</h2><button class="go" data-a="resume">Lanjut</button><button class="btn" data-a="shopplay">Bengkel</button><button class="btn" data-a="menu">Menu utama</button></div></div>`;
  } else if (screen === "win" && sim) {
    const b = book(sim.level.rewards.bookId);
    ui.innerHTML = `<div class="screen dim"><div class="panel"><h2>${sim.level.id === 5 ? "Inti Bumi tenang" : "Penjaga tumbang"}</h2><p class="muted">${sim.level.id === 5 ? "Penjaga terakhir tumbang. Inti Bumi sudah tenang." : `${sim.level.name} selesai.`} Kristal dan hadiah sudah disimpan.</p><button class="loss-card" data-book="${b.id}"><img src="${cover(b.id)}" alt="Sampul ${b.title}"><span><b>${b.title}</b><br><small>${b.author}</small><br><small>Ketuk untuk membaca ringkasan</small></span></button><button class="go" data-a="levels">Pilih lapisan</button><button class="btn" data-a="menu">Menu utama</button></div></div>`;
  } else if (screen === "lose" && sim) {
    const b = book(readerId);
    const cards = s.synopsisCards[b.id] ?? (s.unlockedBookIds.includes(b.id) ? 3 : 1);
    ui.innerHTML = `<div class="screen dim"><div class="panel"><h2>Kapsul berhenti</h2><p class="muted">${sim.loseReason || "Lambung tidak kuat."} Kamu tetap mendapat satu kartu sinopsis. Baca dulu sebelum mencoba lagi.</p><button class="loss-card" data-book="${b.id}"><img src="${cover(b.id)}" alt="Sampul ${b.title}"><span><b>${b.title}</b><br><small>${b.author}</small><br><small>Kartu ${Math.min(3, cards)}/3 · ketuk untuk membaca</small></span></button><button class="go" data-a="retry">Coba lagi</button><button class="btn" data-a="menu">Menu utama</button></div></div>`;
  } else if (screen === "reader") {
    const b = book(readerId);
    const full = s.unlockedBookIds.includes(b.id);
    ui.innerHTML = `<div class="screen dim"><div class="panel reader"><img src="${cover(b.id)}" alt="Sampul ${b.title}" style="width:96px;border-radius:8px"><h2>${b.title}</h2><p class="muted">${b.author}</p><p>${b.synopsis}</p>${full ? b.summary.map((p) => (p.startsWith("## ") ? `<h3>${p.slice(3)}</h3>` : `<p>${p}</p>`)).join("") : `<p>${b.synopsis}</p><p class="muted">Kumpulkan 3 kartu untuk membuka ringkasan lengkap.</p>`}<button class="btn" data-a="readerback">Kembali</button></div></div>`;
  }
  bindScreen();
}

function bindScreen() {
  ui.querySelectorAll<HTMLElement>("[data-a]").forEach((el) => {
    el.addEventListener("click", () => {
      sound.unlock();
      sound.click();
      const a = el.dataset.a;
      if (a === "levels") screen = "levels";
      else if (a === "shop") { shopFromPlay = false; screen = "shop"; }
      else if (a === "shopplay") { shopFromPlay = true; screen = "shop"; }
      else if (a === "books") screen = "books";
      else if (a === "settings") screen = "settings";
      else if (a === "menu") { screen = "menu"; sim = null; world.sim = null; sound.setDrilling(false); }
      else if (a === "resume") screen = "play";
      else if (a === "retry") { startLevel(levelId); return; }
      else if (a === "readerback") screen = readerBack;
      renderUi();
    });
  });
  ui.querySelectorAll<HTMLButtonElement>("[data-level]").forEach((el) => {
    el.addEventListener("click", () => {
      sound.unlock();
      startLevel(Number(el.dataset.level));
    });
  });
  ui.querySelectorAll<HTMLButtonElement>("[data-buy]").forEach((el) => {
    el.addEventListener("click", () => {
      const id = el.dataset.buy as UpgradeId;
      const lv = store.data.upgrades[id] ?? 0;
      const price = upgradePrice(id, lv);
      if (lv >= (UPGRADES.find((u) => u.id === id)?.max ?? 0) || store.data.currency.coins < price) return;
      store.data.currency.coins -= price;
      store.data.upgrades[id] = lv + 1;
      store.save();
      sound.click();
      renderUi();
    });
  });
  ui.querySelectorAll<HTMLElement>("[data-book]").forEach((el) => {
    el.addEventListener("click", () => {
      readerId = el.dataset.book!;
      readerBack = screen === "reader" ? "books" : screen;
      screen = "reader";
      renderUi();
    });
  });
  ui.querySelectorAll<HTMLInputElement>("[data-set]").forEach((el) => {
    el.addEventListener("change", () => {
      const k = el.dataset.set as keyof typeof store.data.settings;
      (store.data.settings as unknown as Record<string, boolean>)[k] = el.checked;
      store.save();
      applySettings();
    });
  });
  ui.querySelector<HTMLSelectElement>("[data-quality]")?.addEventListener("change", (e) => {
    const v = (e.target as HTMLSelectElement).value;
    if (v === "auto" || v === "low" || v === "medium" || v === "high") {
      store.data.settings.quality = v;
      store.save();
      applySettings();
    }
  });
}

function bindPlay() {
  const joy = document.getElementById("joy");
  const knob = document.getElementById("knob");
  const bomb = document.getElementById("bombBtn");
  const pause = document.getElementById("pauseBtn");
  const shop = document.getElementById("shopBtn");
  const setKnob = (x: number, y: number) => {
    if (!knob) return;
    knob.style.transform = `translate(${x * 32}px, ${y * 32}px)`;
  };
  const releaseJoy = () => {
    joyId = null;
    joyX = 0;
    joyY = 0;
    setKnob(0, 0);
  };
  joyRelease = releaseJoy;
  joy?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (joyId !== null && joyId !== e.pointerId) releaseJoy();
    joy.setPointerCapture(e.pointerId);
    joyId = e.pointerId;
    moveJoy(e);
  });
  joy?.addEventListener("pointermove", (e) => {
    if (joyId !== e.pointerId) return;
    moveJoy(e);
  });
  const endJoy = (e: PointerEvent) => {
    if (joyId !== null && joyId !== e.pointerId) return;
    releaseJoy();
  };
  joy?.addEventListener("pointerup", endJoy);
  joy?.addEventListener("pointercancel", endJoy);
  joy?.addEventListener("lostpointercapture", endJoy);
  function moveJoy(e: PointerEvent) {
    if (!joy) return;
    const r = joy.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width * 0.42);
    let y = (e.clientY - (r.top + r.height / 2)) / (r.height * 0.42);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    joyX = x;
    joyY = -y;
    setKnob(x, y);
  }
  bomb?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (sim?.bomb()) {
      sound.boom();
      if (store.data.settings.vibration) navigator.vibrate?.(30);
    }
  });
  pause?.addEventListener("click", () => {
    screen = "pause";
    sound.setDrilling(false);
    renderUi();
  });
  shop?.addEventListener("click", () => {
    shopFromPlay = true;
    screen = "shop";
    renderUi();
  });
}

function inputVector() {
  let x = joyX;
  let y = joyY;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) x -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) x += 1;
  if (keys.has("ArrowUp") || keys.has("KeyW")) y += 1;
  if (keys.has("ArrowDown") || keys.has("KeyS")) y -= 1;
  return { x, y };
}

window.addEventListener("keydown", (e) => {
  keys.add(e.code);
  if (e.code === "Space" && screen === "play") sim?.bomb();
  if ((e.code === "Escape" || e.code === "KeyP") && screen === "play") { screen = "pause"; renderUi(); }
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
function unlockAudio() {
  sound.unlock();
}
window.addEventListener("pointerdown", unlockAudio, { capture: true });
window.addEventListener("pointerup", unlockAudio, { capture: true });
const releaseJoyIf = (id?: number) => {
  if (joyId === null) return;
  if (id !== undefined && id !== joyId) return;
  joyRelease?.();
};
window.addEventListener("pointerup", (e) => releaseJoyIf(e.pointerId));
window.addEventListener("pointercancel", (e) => releaseJoyIf(e.pointerId));
window.addEventListener("touchend", () => releaseJoyIf());
window.addEventListener("touchcancel", () => releaseJoyIf());
window.addEventListener("touchend", unlockAudio, { capture: true });
window.addEventListener("click", unlockAudio, { capture: true });
window.addEventListener("keydown", unlockAudio, { capture: true });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    sound.suspend();
    sound.setDrilling(false);
    if (screen === "play") { screen = "pause"; renderUi(); }
    store.save();
  } else sound.resume();
});
window.addEventListener("focus", () => sound.resume());
window.addEventListener("pageshow", () => sound.resume());
window.addEventListener("pagehide", () => store.save());

let viewW = 0;
let viewH = 0;
let prevX = 0;
let prevY = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const vv = window.visualViewport;
  const nextW = Math.round(vv?.width ?? window.innerWidth);
  const nextH = Math.round(vv?.height ?? window.innerHeight);
  if (nextW !== viewW || nextH !== viewH) {
    viewW = nextW;
    viewH = nextH;
    world.resize();
  }
  const dt = Math.min(0.08, Math.max(0, (now - last) / 1000));
  last = now;
  toastT = Math.max(0, toastT - dt);
  hintT = Math.max(0, hintT - dt);
  hurtT = Math.max(0, hurtT - dt * 1.8);
  if (screen === "play" && sim) {
    acc += dt;
    const v = inputVector();
    sim.setInput(v.x, v.y);
    let steps = 0;
    while (acc >= 1 / 60 && steps < 5) {
      prevX = sim.px;
      prevY = sim.py;
      const wasShop = sim.shopReady;
      const wasCargo = sim.cargo;
      sim.step(1 / 60);
      acc -= 1 / 60;
      steps++;
      if (!wasShop && sim.shopReady && wasCargo > 0) bankNote();
      for (const ev of sim.events) {
        if (ev.type === "crystal") sound.crystal();
        if (ev.type === "relic") { sound.relic(); showToast((ev.text || "Relik") + " aktif."); showHint("Relik bekerja sendiri. Terus mengebor."); }
        if (ev.type === "boom" || ev.type === "bomb") sound.boom();
        if (ev.type === "hurt") { sound.hurt(); hurtT = 0.7; }
        if (ev.type === "dig") sound.dig();
        if (ev.type === "win" || ev.type === "lose") endRun(ev.type === "win");
      }
      if (!shotMode && hintT <= 0 && sim.time > 8 && sim.time < 8.2) showHint("Bom meledakkan kantong gas dan membuka jalan.");
      if (!shotMode && hintT <= 0 && sim.depthM > 80 && sim.depthM < 86) showHint("Kembali ke permukaan atau pos untuk menyimpan kristal.");
      if (!shotMode && hintT <= 0 && sim.level.id === 2 && sim.depthM > 70 && sim.depthM < 76) showHint("Arus lempung mendorong bor ke samping.");
      if (!shotMode && hintT <= 0 && sim.level.id === 3 && sim.depthM > 90 && sim.depthM < 96) showHint("Urat kristal menyengat saat berdenyut. Tunggu redanya.");
      if (!shotMode && hintT <= 0 && sim.level.id === 4 && sim.depthM > 100 && sim.depthM < 106) showHint("Semburan magma naik dari celah. Menjauh saat menyala.");
      if (!shotMode && hintT <= 0 && sim.level.id === 5 && sim.depthM > 80 && sim.depthM < 86) showHint("Denyut inti menarik bor ke bawah dan memanaskan lambung.");
      sim.events.length = 0;
      if (screen !== "play") break;
    }
    if (steps === 0) {
      prevX = sim.px;
      prevY = sim.py;
    }
    if (acc > 1 / 60) acc = 0;
    const alpha = Math.min(1, acc / (1 / 60));
    world.setView(prevX + (sim.px - prevX) * alpha, prevY + (sim.py - prevY) * alpha);
    sound.setDrilling(!!sim?.drilling);
    sound.music(dt, (sim?.depthM ?? 0) > 160);
    if (screen === "play") {
      const fuel = ui.querySelector(".pill span:last-child");
      void fuel;
      renderHudLive();
    }
  } else {
    sound.setDrilling(false);
    sound.music(dt, false);
  }
  if (!document.hidden) sound.ensureRunning();
  world.update(dt, screen === "menu" || screen === "shop", screen === "shop");
  world.render();
}

function renderHudLive() {
  if (!sim || screen !== "play") return;
  const pills = ui.querySelectorAll(".pill span:last-child");
  if (pills[0]) pills[0].textContent = fmt(sim.fuel);
  if (pills[1]) pills[1].textContent = fmt(sim.cargo);
  const depth = ui.querySelector(".levelbox span");
  if (depth) depth.textContent = fmt(sim.depthM) + " m";
  const bars = ui.querySelectorAll(".bars .bar i");
  if (bars[0]) (bars[0] as HTMLElement).style.width = (sim.fuel / sim.maxFuel) * 100 + "%";
  if (bars[1]) (bars[1] as HTMLElement).style.width = (sim.hull / sim.maxHull) * 100 + "%";
  const bomb = ui.querySelector(".bomb small");
  if (bomb) bomb.textContent = String(sim.bombs);
  const shop = document.getElementById("shopBtn");
  if (sim.shopReady && !shop) renderUi();
  if (!sim.shopReady && shop) shop.remove();
  const hintEl = ui.querySelector(".hint");
  if (hintT <= 0 && hintEl) hintEl.remove();
  const toastEl = ui.querySelector(".toast");
  if (toastT <= 0 && toastEl) toastEl.remove();
  const hurt = document.getElementById("hurt");
  if (hurt) hurt.style.opacity = String(hurtT);
}

world.resize();
window.addEventListener("orientationchange", () => world.resize());
if (store.notice) showToast(store.notice);
{
  const preview = new Sim(LEVELS[0], { help: 1 });
  preview.setInput(0, -1);
  for (let i = 0; i < 90; i++) preview.step(1 / 60);
  world.load(preview);
}
const boot = new URLSearchParams(location.search);
const shotMode = boot.get("shot") === "1";
if (boot.get("main") === "1") {
  const lv = Number(boot.get("level") || "1");
  startLevel(lv >= 1 && lv <= 5 ? lv : 1);
}
else renderUi();
if (shotMode) {
  hintT = 0;
  (window as unknown as { __bor?: unknown }).__bor = {
    hold(x: number, y: number) { sim?.setInput(x, y); joyX = x; joyY = y; },
    closeup(on: boolean) { world.closeup = on; ui.style.visibility = on ? "hidden" : "visible"; },
    bomb() { sim?.bomb(); },
    bossBox() { return world.bossDebug(); },
    cave() {
      if (!sim) return;
      const c0 = sim.colAt(sim.bossX);
      const r0 = sim.rowAt(sim.bossY);
      for (let r = r0 - 3; r <= r0 + 2; r++) for (let c = c0 - 3; c <= c0 + 3; c++) {
        if (sim.inb(c, r) && sim.kindAt(c, r) !== "lava" && sim.kindAt(c, r) !== "bed") sim.setKind(c, r, "air");
      }
      sim.px = sim.bossX - 1.7;
      sim.py = sim.bossY + 1.8;
      sim.fuel = Math.max(sim.fuel, 40);
      world.syncTerrain(true);
    },
    step(n: number) {
      if (!sim) return;
      for (let i = 0; i < n && sim.status === "run"; i++) sim.step(1 / 60);
      world.syncTerrain(true);
      hintT = 0;
      ui.querySelector(".hint")?.remove();
    },
    sound() {
      return { state: sound.ctx?.state ?? "none", music: sound.musicGain?.gain.value ?? 0, sfx: sound.sfxGain?.gain.value ?? 0 };
    },
    info() {
      if (!sim) return null;
      const marks: { kind: string; c: number; r: number; x: number; y: number }[] = [];
      for (let r = 0; r < sim.rows; r++) for (let c = 0; c < sim.cols; c++) {
        const k = sim.kindAt(c, r);
        if (k === "crystal" || k === "chest" || k === "gas" || k === "lava") marks.push({ kind: k, c, r, x: sim.worldX(c), y: sim.worldY(r) });
      }
      return { depth: sim.depthM, status: sim.status, px: sim.px, py: sim.py, cargo: sim.cargo, hull: sim.hull, fuel: sim.fuel, bossX: sim.bossX, bossY: sim.bossY, cavern: sim.level.layout.cavernRow, marks };
    },
  };
}
requestAnimationFrame(frame);

void RELICS;
