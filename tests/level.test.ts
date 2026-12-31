import { describe, expect, it } from "vitest";
import { BOOKS, LEVELS, validateLevels } from "../src/game/defs";
import { drive } from "../src/game/autopilot";
import { Sim } from "../src/game/sim";
import { fmt, fmt1 } from "../src/core/format";
import { defaultSave, SaveStore, SAVE_KEY, type KV } from "../src/core/save";
import { claimRun, grantCard, grantFullBook } from "../src/core/rewards";

function play(levelId: number, seconds = 420) {
  const sim = new Sim(LEVELS[levelId - 1], { upgrades: { bor: 0, tangki: 0, lambung: 0, bom: 0 }, help: 1 });
  const steps = Math.floor(seconds * 60);
  for (let i = 0; i < steps && sim.status === "run"; i++) {
    drive(sim);
    sim.step(1 / 60);
    sim.events.length = 0;
  }
  return sim;
}

describe("data", () => {
  it("lima level valid dan buku lengkap", () => {
    expect(LEVELS).toHaveLength(5);
    expect(validateLevels(LEVELS, BOOKS)).toEqual([]);
    expect(BOOKS.length).toBeGreaterThanOrEqual(8);
    for (const b of BOOKS) {
      expect(["Mindset", "Essentialism", "Principles", "Start with Why"]).not.toContain(b.title);
      expect(b.cover).toMatch(/assets\/covers\//);
      expect(b.summary.join(" ").split(/\s+/).length).toBeGreaterThan(500);
    }
  });
  it("format angka Indonesia", () => {
    expect(fmt(2450)).toBe("2.450");
    expect(fmt1(3.2)).toBe("3,2");
  });
});

describe("level 1", () => {
  it("bisa dimenangkan", () => {
    const sim = play(1, 480);
    expect(sim.loseReason).toBe("");
    expect(sim.status).toBe("won");
    expect(sim.bossAlive).toBe(false);
  }, 30000);
});

describe("level 2 sampai 5", () => {
  for (const id of [2, 3, 4, 5]) {
    it(`level ${id} bisa dimenangkan`, () => {
      const sim = play(id, 720);
      expect(sim.loseReason).toBe("");
      expect(sim.status).toBe("won");
      expect(sim.bossAlive).toBe(false);
    }, 60000);
  }

  it("bisa kalah jika diam di lava", () => {
    const sim = new Sim(LEVELS[0]);
    sim.py = sim.worldY(sim.rows - 2);
    sim.px = sim.worldX(4);
    for (let i = 0; i < 60 * 8 && sim.status === "run"; i++) sim.step(1 / 60);
    expect(sim.status).toBe("lost");
  });

  it("terowongan tetap terbuka setelah dibor", () => {
    const sim = new Sim(LEVELS[0]);
    const c = sim.level.spawn[0];
    const r = 4;
    expect(sim.kindAt(c, r)).not.toBe("air");
    sim.setInput(0, -1);
    for (let i = 0; i < 60 * 6; i++) sim.step(1 / 60);
    expect(sim.kindAt(c, r)).toBe("air");
    const dug = sim.kindAt(c, r);
    sim.py = sim.worldY(1);
    expect(sim.kindAt(c, r)).toBe(dug);
  });
});

describe("simpanan dan hadiah", () => {
  it("kartu sinopsis dan hadiah sekali per percobaan", () => {
    const save = defaultSave();
    const card = grantCard(save, BOOKS[0].id);
    expect(card.kind).toBe("card");
    expect(save.synopsisCards[BOOKS[0].id]).toBe(1);
    expect(claimRun(save, "abc")).toBe(true);
    expect(claimRun(save, "abc")).toBe(false);
    const full = grantFullBook(save, BOOKS[1].id);
    expect(full.kind).toBe("full");
    expect(save.portalBookIds).toContain(String(BOOKS[1].portalId));
    expect(save.portalBookIds).not.toContain(BOOKS[1].id);
  });

  it("mengubah id buku lama menjadi id katalog portal", () => {
    const mem = new Map<string, string>();
    const kv: KV = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => void mem.set(k, v),
      removeItem: (k) => void mem.delete(k),
    };
    mem.set(SAVE_KEY, JSON.stringify({ ...defaultSave(), portalBookIds: [BOOKS[0].id, String(BOOKS[0].portalId)] }));
    const store = new SaveStore(kv);
    expect(store.data.portalBookIds).toEqual([String(BOOKS[0].portalId)]);
  });

  it("tidak memanggil localStorage.clear dan hanya memakai kunci sendiri", () => {
    const mem = new Map<string, string>();
    const kv: KV = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => void mem.set(k, v),
      removeItem: (k) => void mem.delete(k),
    };
    mem.set("semuaide_loper_koran_v1", "{}");
    const store = new SaveStore(kv);
    store.data.currency.coins = 12;
    store.save();
    store.reset();
    expect(mem.get("semuaide_loper_koran_v1")).toBe("{}");
    expect(mem.has(SAVE_KEY)).toBe(true);
  });
});
