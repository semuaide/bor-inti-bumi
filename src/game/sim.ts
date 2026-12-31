import {
  CELL,
  cellHardness,
  isDiggable,
  RELICS,
  type CellKind,
  type LevelDef,
} from "./defs";

export type SimStatus = "run" | "won" | "lost";

export interface Creature {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  alive: boolean;
  phase: number;
}

export interface Boulder {
  col: number;
  row: number;
  y: number;
  vy: number;
  falling: boolean;
  shake: number;
  alive: boolean;
}

export interface SimEvent {
  type: string;
  x?: number;
  y?: number;
  text?: string;
}

export interface RunConfig {
  upgrades?: Record<string, number>;
  help?: number;
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class Sim {
  level: LevelDef;
  cols: number;
  rows: number;
  kind: CellKind[];
  hp: Float32Array;
  px: number;
  py: number;
  vx = 0;
  vy = 0;
  face = -Math.PI / 2;
  fuel: number;
  maxFuel: number;
  hull: number;
  maxHull: number;
  cargo = 0;
  banked = 0;
  bombs: number;
  maxBombs: number;
  relics: string[] = [];
  creatures: Creature[] = [];
  boulders: Boulder[] = [];
  crystalsGot = 0;
  status: SimStatus = "run";
  loseReason = "";
  events: SimEvent[] = [];
  inputX = 0;
  inputY = 0;
  drilling = false;
  drillTarget = -1;
  inv = 0;
  time = 0;
  depthM = 0;
  bossHp: number;
  bossMax: number;
  bossX: number;
  bossY: number;
  bossAlive = true;
  bossCd = 1.6;
  bossTele = 0;
  shopReady = false;
  bankedHere = false;
  help: number;
  drillLv: number;
  bombLv: number;
  runId: string;
  visitedCheck = new Set<number>();
  hint = "";
  relicRnd: () => number = () => 0.5;

  constructor(level: LevelDef, cfg: RunConfig = {}) {
    this.level = level;
    this.cols = level.cols;
    this.rows = level.rows;
    this.kind = new Array(this.cols * this.rows).fill("soil");
    this.hp = new Float32Array(this.cols * this.rows);
    const up = cfg.upgrades ?? {};
    this.help = cfg.help ?? 1;
    this.drillLv = up.bor ?? 0;
    this.bombLv = up.bom ?? 0;
    const tank = up.tangki ?? 0;
    const hullLv = up.lambung ?? 0;
    const fuelBoost = this.help < 0.9 ? 18 : this.help < 1 ? 8 : 0;
    const hullBoost = this.help < 0.9 ? 16 : this.help < 1 ? 8 : 0;
    this.maxFuel = level.rules.fuel + tank * 16 + fuelBoost;
    this.fuel = this.maxFuel;
    this.maxHull = level.rules.hull + hullLv * 14 + hullBoost;
    this.hull = this.maxHull;
    this.maxBombs = level.rules.bombs + this.bombLv + (this.help < 0.9 ? 1 : 0);
    this.bombs = this.maxBombs;
    this.bossMax = Math.round(level.boss.hp * (this.help < 1 ? 0.86 : this.help));
    this.bossHp = this.bossMax;
    this.runId = "run-" + level.id + "-" + Math.floor(Math.random() * 1e9);
    this.relicRnd = seeded(level.seed ^ 0x9e3779b9);
    this.generate();
    const [sc, sr] = level.spawn;
    this.px = this.worldX(sc);
    this.py = this.worldY(sr);
    this.bossX = this.worldX(Math.floor(this.cols / 2));
    this.bossY = this.worldY(level.layout.cavernRow + 3);
    this.depthM = 0;
  }

  idx(c: number, r: number) {
    return r * this.cols + c;
  }
  inb(c: number, r: number) {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows;
  }
  worldX(c: number) {
    return (c + 0.5 - this.cols / 2) * CELL;
  }
  worldY(r: number) {
    return -(r + 0.5) * CELL;
  }
  colAt(x: number) {
    return Math.floor(x / CELL + this.cols / 2);
  }
  rowAt(y: number) {
    return Math.floor(-y / CELL);
  }
  kindAt(c: number, r: number): CellKind {
    if (!this.inb(c, r)) return "bed";
    return this.kind[this.idx(c, r)];
  }
  setKind(c: number, r: number, k: CellKind) {
    if (!this.inb(c, r)) return;
    const i = this.idx(c, r);
    this.kind[i] = k;
    this.hp[i] = cellHardness(k);
  }

  generate() {
    const rnd = seeded(this.level.seed);
    const strata = this.level.layout.strata;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        let k: CellKind = "hard";
        if (r <= 1) k = "air";
        else if (c === 0 || c === this.cols - 1 || r === this.rows - 1) k = "bed";
        else {
          const band = strata.find((s) => r <= s.until);
          const name = band?.kind ?? "keras";
          k = name === "tanah" ? "soil" : name === "lempung" ? "clay" : name === "batu" ? "rock" : "hard";
          if (rnd() < 0.04 && r > 4) k = k === "soil" ? "clay" : k;
        }
        this.setKind(c, r, k);
      }
    }
    const mid = Math.floor(this.cols / 2);
    for (let r = 0; r <= 3; r++) this.setKind(mid, r, "air");
    this.setKind(mid - 1, 2, "air");
    this.setKind(mid + 1, 2, "air");

    for (const [cc, rr] of this.level.checkpoints) {
      for (let r = rr - 1; r <= rr + 1; r++) for (let c = cc - 1; c <= cc + 1; c++) {
        if (this.inb(c, r) && this.kindAt(c, r) !== "bed") this.setKind(c, r, "air");
      }
    }

    const cav = this.level.layout.cavernRow;
    for (let r = cav; r < this.rows - 1; r++) {
      for (let c = 2; c < this.cols - 2; c++) {
        if (r >= this.rows - 2) this.setKind(c, r, "lava");
        else this.setKind(c, r, "air");
      }
    }
    for (let c = mid - 1; c <= mid + 1; c++) this.setKind(c, cav - 1, "clay");

    const count = (type: string) => this.level.entities.find((e) => e.type === type)?.count ?? 0;
    this.scatter("crystal", count("kristal"), rnd, 4);
    this.scatter("chest", count("peti"), rnd, 8);
    this.scatterGas(count("gas"), rnd);
    this.scatterLava(count("lava"), rnd);
    this.placeBoulders(count("batu_jatuh"), rnd);
    this.placeCreatures(count("cacing"), rnd);
    this.ensurePath();
  }

  scatter(kind: CellKind, n: number, rnd: () => number, minRow: number) {
    let placed = 0;
    let guard = 0;
    while (placed < n && guard++ < 800) {
      const c = 2 + Math.floor(rnd() * (this.cols - 4));
      const r = minRow + Math.floor(rnd() * (this.level.layout.cavernRow - minRow - 2));
      const k = this.kindAt(c, r);
      if (k === "soil" || k === "clay" || k === "rock" || k === "hard") {
        this.setKind(c, r, kind);
        placed++;
      }
    }
  }

  scatterGas(n: number, rnd: () => number) {
    let placed = 0;
    let guard = 0;
    while (placed < n && guard++ < 600) {
      const c = 2 + Math.floor(rnd() * (this.cols - 4));
      const r = 10 + Math.floor(rnd() * (this.level.layout.cavernRow - 14));
      if (!isDiggable(this.kindAt(c, r)) || this.kindAt(c, r) === "chest") continue;
      this.setKind(c, r, "gas");
      if (rnd() < 0.7 && isDiggable(this.kindAt(c + 1, r))) this.setKind(c + 1, r, "gas");
      if (rnd() < 0.45 && isDiggable(this.kindAt(c, r + 1))) this.setKind(c, r + 1, "gas");
      placed++;
    }
  }

  scatterLava(n: number, rnd: () => number) {
    let placed = 0;
    let guard = 0;
    while (placed < n && guard++ < 400) {
      const c = 2 + Math.floor(rnd() * (this.cols - 4));
      const r = Math.floor(this.rows * 0.55) + Math.floor(rnd() * (this.level.layout.cavernRow - Math.floor(this.rows * 0.55) - 2));
      if (Math.abs(c - this.cols / 2) < 2) continue;
      if (!isDiggable(this.kindAt(c, r))) continue;
      this.setKind(c, r, "lava");
      if (rnd() < 0.5) this.setKind(c, r + 1, "lava");
      placed++;
    }
  }

  placeBoulders(n: number, rnd: () => number) {
    let placed = 0;
    let guard = 0;
    while (placed < n && guard++ < 400) {
      const c = 2 + Math.floor(rnd() * (this.cols - 4));
      const r = 8 + Math.floor(rnd() * (this.level.layout.cavernRow - 12));
      if (!isDiggable(this.kindAt(c, r))) continue;
      this.boulders.push({ col: c, row: r, y: this.worldY(r), vy: 0, falling: false, shake: 0, alive: true });
      placed++;
    }
  }

  placeCreatures(n: number, rnd: () => number) {
    for (let i = 0; i < n; i++) {
      const c = 3 + Math.floor(rnd() * (this.cols - 6));
      const r = 14 + Math.floor(rnd() * (this.level.layout.cavernRow - 18));
      this.creatures.push({
        x: this.worldX(c),
        y: this.worldY(r),
        vx: 0,
        vy: 0,
        hp: 3,
        alive: true,
        phase: rnd() * 6,
      });
    }
  }

  ensurePath() {
    const start = this.level.spawn;
    const goal: [number, number] = [Math.floor(this.cols / 2), this.level.layout.cavernRow + 1];
    if (this.reachable(start, goal)) return;
    let c = start[0];
    let r = start[1];
    while (r < goal[1]) {
      if (this.kindAt(c, r) === "lava" || this.kindAt(c, r) === "bed") this.setKind(c, r, "clay");
      r++;
      if (c < goal[0]) c++;
      else if (c > goal[0]) c--;
    }
  }

  reachable(a: [number, number], b: [number, number]) {
    const seen = new Set<number>();
    const q: [number, number][] = [a];
    seen.add(this.idx(a[0], a[1]));
    while (q.length) {
      const [c, r] = q.pop()!;
      if (c === b[0] && r === b[1]) return true;
      for (const [dc, dr] of DIRS) {
        const nc = c + dc;
        const nr = r + dr;
        if (!this.inb(nc, nr)) continue;
        const k = this.kindAt(nc, nr);
        if (k === "lava" || k === "bed") continue;
        const id = this.idx(nc, nr);
        if (seen.has(id)) continue;
        seen.add(id);
        q.push([nc, nr]);
      }
    }
    return false;
  }

  setInput(x: number, y: number) {
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    this.inputX = x;
    this.inputY = y;
  }

  drillPower() {
    let p = 1 + this.drillLv * 0.22;
    if (this.relics.includes("kilat")) p *= 1.22;
    if (this.help < 1) p *= 1.08;
    return p;
  }

  fuelRate() {
    let d = this.level.rules.fuelDrain;
    if (this.relics.includes("hemat")) d *= 0.78;
    if (this.help < 1) d *= 0.86;
    return d;
  }

  hurt(amount: number, reason: string) {
    if (this.inv > 0 || this.status !== "run") return;
    let dmg = amount;
    if (this.relics.includes("tahan")) dmg *= 0.62;
    if (this.help < 1) dmg *= 0.8;
    this.hull -= dmg;
    this.inv = 0.55;
    this.events.push({ type: "hurt", text: reason });
    if (this.hull <= 0) {
      this.hull = 0;
      this.status = "lost";
      this.loseReason = reason;
      this.events.push({ type: "lose", text: reason });
    }
  }

  breakCell(c: number, r: number) {
    const k = this.kindAt(c, r);
    if (k === "air" || k === "bed" || k === "lava") return;
    const x = this.worldX(c);
    const y = this.worldY(r);
    this.setKind(c, r, "air");
    this.events.push({ type: "dig", x, y });
    if (k === "crystal") {
      this.cargo += 1;
      this.crystalsGot += 1;
      this.events.push({ type: "crystal", x, y });
    } else if (k === "chest") {
      const pool = this.level.powerups.filter((p) => !this.relics.includes(p));
      const relic = pool[Math.floor(this.relicRnd() * pool.length)] ?? "magnet";
      this.relics.push(relic);
      this.cargo += 4;
      this.crystalsGot += 4;
      this.events.push({ type: "relic", x, y, text: RELICS[relic]?.name ?? relic });
    } else if (k === "gas") {
      this.explodeGas(c, r);
    }
    this.wakeBoulders();
  }

  explodeGas(c0: number, r0: number) {
    const radius = this.relics.includes("gema") ? 3 : 2;
    const q: [number, number][] = [[c0, r0]];
    const seen = new Set<string>([c0 + "," + r0]);
    const blast: [number, number][] = [];
    while (q.length) {
      const [c, r] = q.pop()!;
      blast.push([c, r]);
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          if (Math.hypot(dc, dr) > radius + 0.2) continue;
          const nc = c + dc;
          const nr = r + dr;
          const key = nc + "," + nr;
          if (seen.has(key) || !this.inb(nc, nr)) continue;
          if (this.kindAt(nc, nr) === "gas") {
            seen.add(key);
            q.push([nc, nr]);
          }
        }
      }
    }
    for (const [c, r] of blast) {
      if (this.kindAt(c, r) === "gas") this.setKind(c, r, "air");
      for (const [dc, dr] of DIRS) {
        const nc = c + dc;
        const nr = r + dr;
        const k = this.kindAt(nc, nr);
        if (k === "soil" || k === "clay" || k === "crystal") this.setKind(nc, nr, "air");
      }
      const x = this.worldX(c);
      const y = this.worldY(r);
      this.events.push({ type: "boom", x, y });
      if (Math.hypot(this.px - x, this.py - y) < 1.7) this.hurt(16, "Ledakan gas");
      for (const cr of this.creatures) {
        if (cr.alive && Math.hypot(cr.x - x, cr.y - y) < 1.8) {
          cr.hp -= 2;
          if (cr.hp <= 0) cr.alive = false;
        }
      }
      if (this.bossAlive && Math.hypot(this.bossX - x, this.bossY - y) < 2.4) this.hitBoss(18);
    }
    this.wakeBoulders();
  }

  wakeBoulders() {
    for (const b of this.boulders) {
      if (!b.alive || b.falling) continue;
      const below = this.kindAt(b.col, b.row + 1);
      if (below === "air" && b.shake <= 0) b.shake = 0.001;
    }
  }

  bomb() {
    if (this.status !== "run" || this.bombs <= 0) return false;
    this.bombs--;
    const radius = 1.6 + this.bombLv * 0.25 + (this.relics.includes("gema") ? 0.45 : 0);
    const c0 = this.colAt(this.px);
    const r0 = this.rowAt(this.py);
    let chained = false;
    for (let r = r0 - 3; r <= r0 + 3; r++) {
      for (let c = c0 - 3; c <= c0 + 3; c++) {
        if (!this.inb(c, r)) continue;
        const x = this.worldX(c);
        const y = this.worldY(r);
        if (Math.hypot(x - this.px, y - this.py) > radius + 1.1) continue;
        const k = this.kindAt(c, r);
        if (k === "gas") {
          this.explodeGas(c, r);
          chained = true;
        } else if (k === "soil" || k === "clay" || k === "crystal" || k === "chest") {
          this.breakCell(c, r);
        } else if (k === "rock" && Math.hypot(x - this.px, y - this.py) < radius) {
          this.breakCell(c, r);
        }
      }
    }
    for (const cr of this.creatures) {
      if (cr.alive && Math.hypot(cr.x - this.px, cr.y - this.py) < radius + 0.6) {
        cr.hp -= 2;
        if (cr.hp <= 0) cr.alive = false;
      }
    }
    if (this.bossAlive && Math.hypot(this.bossX - this.px, this.bossY - this.py) < radius + 1.2) this.hitBoss(22 + this.bombLv * 4);
    this.events.push({ type: "bomb", x: this.px, y: this.py, text: chained ? "gas" : "bom" });
    this.inv = Math.max(this.inv, 0.25);
    return true;
  }

  hitBoss(dmg: number) {
    if (!this.bossAlive) return;
    this.bossHp -= dmg;
    this.events.push({ type: "bosshit", x: this.bossX, y: this.bossY });
    if (this.bossHp <= 0) {
      this.bossHp = 0;
      this.bossAlive = false;
      this.status = "won";
      this.events.push({ type: "win" });
    }
  }

  atSurface() {
    return this.py > -1.6;
  }

  nearCheckpoint() {
    const c = this.colAt(this.px);
    const r = this.rowAt(this.py);
    return this.level.checkpoints.some(([cc, rr]) => Math.abs(c - cc) <= 1 && Math.abs(r - rr) <= 1 && this.kindAt(cc, rr) === "air");
  }

  bank() {
    if (this.cargo <= 0 && this.fuel >= this.maxFuel - 0.5) {
      this.shopReady = this.atSurface() || this.nearCheckpoint();
      return;
    }
    if (!(this.atSurface() || this.nearCheckpoint())) return;
    this.banked += this.cargo;
    this.cargo = 0;
    this.fuel = this.maxFuel;
    this.bombs = this.maxBombs;
    this.hull = Math.min(this.maxHull, this.hull + 12);
    this.shopReady = true;
    this.events.push({ type: "bank" });
  }

  solidAt(x: number, y: number, rad: number): { c: number; r: number; k: CellKind } | null {
    const c0 = this.colAt(x - rad);
    const c1 = this.colAt(x + rad);
    const r0 = this.rowAt(y + rad);
    const r1 = this.rowAt(y - rad);
    let best: { c: number; r: number; k: CellKind; d: number } | null = null;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const k = this.kindAt(c, r);
        if (k === "air") continue;
        const cx = this.worldX(c);
        const cy = this.worldY(r);
        const dx = Math.max(Math.abs(x - cx) - 0.5, 0);
        const dy = Math.max(Math.abs(y - cy) - 0.5, 0);
        const d = Math.hypot(dx, dy);
        if (d < rad && (!best || d < best.d)) best = { c, r, k, d };
      }
    }
    return best;
  }

  step(dt: number) {
    if (this.status !== "run") return;
    this.time += dt;
    this.inv = Math.max(0, this.inv - dt);
    const spd = 3.35;
    const wantX = this.inputX * spd;
    const wantY = this.inputY * spd;
    const ease = 1 - Math.exp(-18 * dt);
    this.vx += (wantX - this.vx) * ease;
    this.vy += (wantY - this.vy) * ease;
    if (Math.hypot(this.vx, this.vy) < 0.02 && Math.hypot(this.inputX, this.inputY) < 0.05) {
      this.vx = 0;
      this.vy = 0;
    }
    if (Math.hypot(this.inputX, this.inputY) > 0.15) this.face = Math.atan2(this.inputY, this.inputX);

    const moving = Math.hypot(this.vx, this.vy) > 0.05;
    if (moving) this.fuel -= dt * 2.1 * this.fuelRate();

    let nx = this.px + this.vx * dt;
    let ny = this.py + this.vy * dt;
    const rad = 0.36;
    const hit = this.solidAt(nx, ny, rad);
    this.drilling = false;
    this.drillTarget = -1;
    if (hit) {
      if (hit.k === "lava") {
        this.inv = 0;
        this.hurt(48 * dt * 3, "Lava");
        this.inv = 0;
        nx = this.px;
        ny = this.py;
      } else if (hit.k === "bed") {
        nx = this.px;
        ny = this.py;
      } else if (isDiggable(hit.k)) {
        this.drilling = true;
        const i = this.idx(hit.c, hit.r);
        this.drillTarget = i;
        this.hp[i] -= dt * this.drillPower();
        this.fuel -= dt * 3.4 * this.fuelRate();
        if (this.hp[i] <= 0) this.breakCell(hit.c, hit.r);
        nx = this.px + this.vx * dt * 0.15;
        ny = this.py + this.vy * dt * 0.15;
        const again = this.solidAt(nx, ny, rad);
        if (again) {
          nx = this.px;
          ny = this.py;
        }
      }
    }
    this.px = nx;
    this.py = ny;

    const minX = this.worldX(1) - 0.1;
    const maxX = this.worldX(this.cols - 2) + 0.1;
    this.px = Math.max(minX, Math.min(maxX, this.px));
    this.py = Math.min(-0.4, this.py);

    if (this.relics.includes("magnet")) {
      const c0 = this.colAt(this.px);
      const r0 = this.rowAt(this.py);
      for (let r = r0 - 2; r <= r0 + 2; r++) for (let c = c0 - 2; c <= c0 + 2; c++) {
        if (this.kindAt(c, r) === "crystal" && Math.hypot(this.worldX(c) - this.px, this.worldY(r) - this.py) < 1.5) {
          this.breakCell(c, r);
        }
      }
    } else {
      const c = this.colAt(this.px);
      const r = this.rowAt(this.py);
      for (const [dc, dr] of [[0, 0], ...DIRS] as const) {
        if (this.kindAt(c + dc, r + dr) === "crystal" && Math.hypot(this.worldX(c + dc) - this.px, this.worldY(r + dr) - this.py) < 0.85) {
          this.breakCell(c + dc, r + dr);
        }
      }
    }

    this.updateBoulders(dt);
    this.updateCreatures(dt);
    this.updateMechanic(dt);
    this.updateBoss(dt);

    if (this.atSurface() || this.nearCheckpoint()) this.bank();
    else this.shopReady = false;

    const maxDepth = this.rows * CELL;
    this.depthM = Math.max(0, Math.round(((-this.py) / maxDepth) * this.level.depthM));

    if (this.fuel <= 0) {
      this.fuel = 0;
      if (!this.atSurface()) {
        this.status = "lost";
        this.loseReason = "Bahan bakar habis";
        this.events.push({ type: "lose", text: this.loseReason });
      }
    }
  }

  updateBoulders(dt: number) {
    for (const b of this.boulders) {
      if (!b.alive) continue;
      if (!b.falling) {
        const below = this.kindAt(b.col, b.row + 1);
        if (below === "air") {
          b.shake += dt;
          if (b.shake > 0.7) b.falling = true;
        } else b.shake = 0;
        continue;
      }
      b.vy -= 11 * dt;
      b.y += b.vy * dt;
      const r = this.rowAt(b.y);
      if (r > b.row) b.row = r;
      const under = this.kindAt(b.col, this.rowAt(b.y - 0.45));
      if (under !== "air" && under !== "lava") {
        b.falling = false;
        b.vy = 0;
        b.y = this.worldY(this.rowAt(b.y));
        b.row = this.rowAt(b.y);
      }
      if (Math.hypot(this.px - this.worldX(b.col), this.py - b.y) < 0.7) this.hurt(14, "Batu jatuh");
      if (b.y < this.worldY(this.rows - 2)) b.alive = false;
    }
  }

  updateCreatures(dt: number) {
    for (const cr of this.creatures) {
      if (!cr.alive) continue;
      cr.phase += dt;
      const dx = this.px - cr.x;
      const dy = this.py - cr.y;
      const dist = Math.hypot(dx, dy) || 1;
      const aggro = dist < 7;
      const sp = aggro ? 1.55 : 0.7;
      const tx = aggro ? dx / dist : Math.cos(cr.phase * 0.7);
      const ty = aggro ? dy / dist : Math.sin(cr.phase * 0.9);
      cr.x += tx * sp * dt;
      cr.y += ty * sp * dt;
      const c = this.colAt(cr.x);
      const r = this.rowAt(cr.y);
      const k = this.kindAt(c, r);
      if (k === "soil" || k === "clay") {
        // worms chew soft ground slowly
        const i = this.idx(c, r);
        this.hp[i] -= dt * 0.15;
      }
      if (k === "lava" || k === "bed") {
        cr.x -= tx * sp * dt;
        cr.y -= ty * sp * dt;
      }
      if (dist < 0.72) this.hurt(10, "Cacing penggali");
      const pushing = Math.hypot(this.inputX, this.inputY) > 0.2;
      if ((this.drilling || pushing) && dist < 1.05) {
        cr.hp -= dt * 3.8 * this.drillPower();
        if (cr.hp <= 0) {
          cr.alive = false;
          this.events.push({ type: "critter", x: cr.x, y: cr.y });
        }
      }
    }
  }

  updateMechanic(dt: number) {
    const id = this.level.id;
    if (id === 2) {
      const r = this.rowAt(this.py);
      const band = this.level.layout.strata.find((s) => r <= s.until);
      if (band?.kind === "lempung") {
        this.px += Math.sin(this.time * 1.35) * 0.72 * dt;
        this.px = Math.max(this.worldX(1), Math.min(this.worldX(this.cols - 2), this.px));
      }
    } else if (id === 3) {
      const pulse = Math.sin(this.time * 2.4) > 0.55;
      if (pulse && this.drilling && this.drillTarget >= 0 && this.kind[this.drillTarget] === "crystal") {
        this.hurt(10 * dt, "Denyut urat kristal");
      }
    } else if (id === 4) {
      const beat = Math.floor(this.time / 2.8);
      if (beat !== this.ventBeat) {
        this.ventBeat = beat;
        this.ventX = this.px + (Math.sin(beat * 2.1) * 1.4);
        this.events.push({ type: "vent", x: this.ventX, y: this.py - 1.2 });
      }
      const phase = this.time % 2.8;
      if (phase > 1.7 && phase < 2.35 && Math.abs(this.px - this.ventX) < 0.7) this.hurt(16 * dt, "Semburan magma");
    } else if (id === 5) {
      if (!this.nearCheckpoint() && !this.atSurface()) this.py -= 0.22 * dt;
      if (Math.sin(this.time * 1.15) > 0.72) this.hurt(3.2 * dt, "Panas inti");
    }
  }

  ventBeat = -1;
  ventX = 0;

  updateBoss(dt: number) {
    if (!this.bossAlive) return;
    const cavTop = this.worldY(this.level.layout.cavernRow);
    if (this.py > cavTop + 1.5) return;
    this.bossCd -= dt;
    if (this.bossTele > 0) {
      this.bossTele -= dt;
      if (this.bossTele <= 0) {
        if (Math.hypot(this.px - this.bossX, this.py - this.bossY) < 2.15) this.hurt(12, "Hantaman penjaga");
        this.events.push({ type: "bossslam", x: this.bossX, y: this.bossY });
        this.bossCd = 2.1;
      }
    } else if (this.bossCd <= 0) {
      this.bossTele = 0.7;
      this.events.push({ type: "bosswarn", x: this.bossX, y: this.bossY });
    }
    const dist = Math.hypot(this.px - this.bossX, this.py - this.bossY);
    const pushing = Math.hypot(this.inputX, this.inputY) > 0.2;
    if (dist < 1.45 && pushing) {
      this.drilling = true;
      this.hitBoss(dt * 36 * this.drillPower());
    }
    if (dist < 0.8 && this.bossTele <= 0 && !pushing) this.hurt(6, this.level.boss.name);
  }

  snapshotDug(): boolean[] {
    return this.kind.map((k) => k === "air");
  }
}
