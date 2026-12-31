import { isDiggable, type CellKind } from "./defs";
import type { Sim } from "./sim";

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function passable(k: CellKind) {
  return k === "air" || isDiggable(k);
}

function cost(k: CellKind) {
  if (k === "air") return 1;
  if (k === "soil" || k === "crystal" || k === "chest" || k === "gas") return 3;
  if (k === "clay") return 4;
  if (k === "rock") return 6;
  if (k === "hard") return 9;
  return 99;
}

export function findPath(sim: Sim, sc: number, sr: number, gc: number, gr: number): [number, number][] {
  const cols = sim.cols;
  const key = (c: number, r: number) => r * cols + c;
  const came = new Map<number, number>();
  const dist = new Map<number, number>();
  const open: [number, number, number][] = [[0, sc, sr]];
  dist.set(key(sc, sr), 0);
  let found = false;
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]);
    const [, c, r] = open.shift()!;
    if (c === gc && r === gr) {
      found = true;
      break;
    }
    const base = dist.get(key(c, r)) ?? 0;
    for (const [dc, dr] of DIRS) {
      const nc = c + dc;
      const nr = r + dr;
      if (!sim.inb(nc, nr)) continue;
      const k = sim.kindAt(nc, nr);
      if (!passable(k)) continue;
      const nd = base + cost(k);
      const id = key(nc, nr);
      if (nd < (dist.get(id) ?? 1e9)) {
        dist.set(id, nd);
        came.set(id, key(c, r));
        open.push([nd, nc, nr]);
      }
    }
  }
  if (!found) return [];
  const path: [number, number][] = [];
  let cur = key(gc, gr);
  const start = key(sc, sr);
  while (cur !== start) {
    path.push([cur % cols, Math.floor(cur / cols)]);
    const prev = came.get(cur);
    if (prev === undefined) return [];
    cur = prev;
  }
  path.reverse();
  return path;
}

function nearestSafe(sim: Sim, c: number, r: number): [number, number] {
  let best: [number, number] = [sim.level.spawn[0], 1];
  let bestNeed = fuelNeed(sim, c, r, best[0], best[1]);
  for (const [cc, rr] of sim.level.checkpoints) {
    const need = fuelNeed(sim, c, r, cc, rr);
    if (need < bestNeed) {
      bestNeed = need;
      best = [cc, rr];
    }
  }
  return best;
}

function fuelNeed(sim: Sim, c: number, r: number, gc: number, gr: number) {
  const path = findPath(sim, c, r, gc, gr);
  let need = 8;
  for (const [pc, pr] of path) need += sim.kindAt(pc, pr) === "air" ? 1.15 : 3.8;
  return need * sim.fuelRate() * 1.35 + 10;
}

function dodgeDir(sim: Sim, prefer: number) {
  const side = prefer >= 0 ? 1 : -1;
  const open = (dir: number) => {
    const k = sim.kindAt(sim.colAt(sim.px + dir * 0.85), sim.rowAt(sim.py));
    return k === "air" || isDiggable(k);
  };
  if (open(side)) return side;
  if (open(-side)) return -side;
  return side;
}

export function drive(sim: Sim) {
  if (sim.status !== "run") return;
  const c = sim.colAt(sim.px);
  const r = sim.rowAt(sim.py);

  const rock = sim.boulders.find((b) => b.alive && (b.falling || b.shake > 0) && Math.abs(sim.worldX(b.col) - sim.px) < 0.95 && b.y >= sim.py - 0.2 && b.y - sim.py < 4.2);
  const fuelCritical = sim.fuel < 16;
  if (rock && !(fuelCritical && !(rock.falling && rock.y - sim.py < 1.5))) {
    sim.setInput(dodgeDir(sim, sim.px >= sim.worldX(rock.col) ? 1 : -1), 0.05);
    return;
  }

  if (sim.level.id === 4) {
    const phase = sim.time % 2.8;
    if (phase > 1.35 && phase < 2.45 && Math.abs(sim.px - sim.ventX) < 1.15) {
      sim.setInput(sim.px >= sim.ventX ? 1 : -1, 0.05);
      return;
    }
  }

  if (sim.bossAlive && sim.py < sim.worldY(sim.level.layout.cavernRow) + 1.2) {
    if (sim.bossTele > 0.05) {
      const away = sim.px >= sim.bossX ? 1 : -1;
      sim.setInput(away, 0.55);
      return;
    }
    const dx = sim.bossX - sim.px;
    const dy = sim.bossY - sim.py;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 1.15 && sim.bombs > 0 && sim.bossHp < sim.bossMax * 0.7) sim.bomb();
    sim.setInput(dx / d, dy / d);
    return;
  }

  const safe = nearestSafe(sim, c, r);
  const reserve = fuelNeed(sim, c, r, safe[0], safe[1]);
  const lowFuel = sim.fuel < Math.max(sim.maxFuel * 0.42, reserve);
  const hurt = sim.hull < sim.maxHull * (sim.level.id >= 4 ? 0.52 : 0.38);
  const returning = (lowFuel || hurt) && !sim.atSurface();

  const threat = sim.creatures.find((cr) => cr.alive && Math.hypot(cr.x - sim.px, cr.y - sim.py) < 1.05);
  if (threat && sim.hull > 16) {
    const dx = threat.x - sim.px;
    const dy = threat.y - sim.py;
    const d = Math.hypot(dx, dy) || 1;
    sim.setInput(dx / d, dy / d);
    return;
  }

  if (sim.level.id === 3 && Math.sin(sim.time * 2.4) > 0.55) {
    for (let rr = r - 1; rr <= r + 1; rr++) for (let cc = c - 1; cc <= c + 1; cc++) {
      if (sim.kindAt(cc, rr) === "crystal" && Math.hypot(sim.worldX(cc) - sim.px, sim.worldY(rr) - sim.py) < 1.05) {
        sim.setInput(0, 0);
        return;
      }
    }
  }

  let goalC = Math.floor(sim.cols / 2);
  let goalR = sim.level.layout.cavernRow + 2;
  if (returning) {
    goalC = safe[0];
    goalR = safe[1];
  } else {
    const ahead = sim.level.checkpoints
      .filter(([, rr]) => rr > r + 1)
      .sort((a, b) => a[1] - b[1])[0];
    if (ahead) {
      goalC = ahead[0];
      goalR = ahead[1];
    }
  }

  const gasNear = (() => {
    for (let rr = r - 2; rr <= r + 2; rr++) for (let cc = c - 2; cc <= c + 2; cc++) {
      if (sim.kindAt(cc, rr) === "gas") return true;
    }
    return false;
  })();
  if (gasNear && sim.bombs > 0 && sim.fuel > 12) sim.bomb();

  const path = findPath(sim, c, r, goalC, goalR);
  const next = path[0] ?? [goalC, goalR];
  const tx = sim.worldX(next[0]);
  const ty = sim.worldY(next[1]);
  const dx = tx - sim.px;
  const dy = ty - sim.py;
  const d = Math.hypot(dx, dy) || 1;
  sim.setInput(dx / d, dy / d);
}
