import levelsJson from "../data/levels.json";
import booksJson from "../data/books.json";

export type CellKind = "air" | "soil" | "clay" | "rock" | "hard" | "lava" | "bed" | "gas" | "crystal" | "chest";

export interface LevelDef {
  id: number;
  name: string;
  theme: string;
  mechanic: string;
  difficulty: string;
  camera: string;
  seed: number;
  depthM: number;
  cols: number;
  rows: number;
  timeLimitSec: number | null;
  objectives: { type: string; target: number }[];
  lose: { type: string }[];
  stars: { type: string; value?: number }[];
  spawn: [number, number];
  checkpoints: [number, number][];
  layout: { strata: { kind: string; until: number }[]; cavernRow: number };
  entities: { type: string; count: number }[];
  waves: unknown[];
  boss: { id: string; name: string; hp: number };
  powerups: string[];
  rewards: { coins: number; bookId: string };
  rules: { fuel: number; hull: number; bombs: number; fuelDrain: number };
}

export interface Book {
  id: string;
  portalId: number;
  title: string;
  author: string;
  cover: string;
  synopsis: string;
  summary: string[];
}

export const LEVELS = (levelsJson as unknown as { levels: LevelDef[] }).levels;
export const BOOKS = booksJson as Book[];

export const CELL = 1;
export const RELICS: Record<string, { name: string; desc: string }> = {
  magnet: { name: "Magnet Kristal", desc: "Kristal di dekat kapsul tertarik sendiri." },
  hemat: { name: "Tangki Hemat", desc: "Bor memakai bahan bakar lebih irit." },
  tahan: { name: "Pelat Tahan Panas", desc: "Lava dan ledakan melukai lebih ringan." },
  gema: { name: "Gema Ledak", desc: "Bom dan kantong gas menjangkau lebih jauh." },
  kilat: { name: "Mata Bor Kilat", desc: "Lapisan tanah terkikis lebih cepat." },
};

export const UPGRADES = [
  { id: "bor", name: "Bor", desc: "Mengebor lebih cepat.", max: 5, base: 40 },
  { id: "tangki", name: "Tangki", desc: "Kapasitas bahan bakar lebih besar.", max: 5, base: 36 },
  { id: "lambung", name: "Lambung", desc: "Lambung lebih tebal.", max: 5, base: 42 },
  { id: "bom", name: "Bom", desc: "Tambahan bom di awal dan daya ledak.", max: 4, base: 48 },
] as const;

export type UpgradeId = (typeof UPGRADES)[number]["id"];

export function upgradePrice(id: UpgradeId, level: number): number {
  const def = UPGRADES.find((u) => u.id === id)!;
  return def.base + level * 28;
}

export function validateLevels(levels: LevelDef[], books: Book[]): string[] {
  const err: string[] = [];
  const ids = new Set<number>();
  const bookIds = new Set(books.map((b) => b.id));
  if (levels.length !== 5) err.push("Harus ada 5 level.");
  for (const lv of levels) {
    if (ids.has(lv.id)) err.push("ID level ganda: " + lv.id);
    ids.add(lv.id);
    if (!lv.objectives.length) err.push("Level " + lv.id + " tanpa syarat menang.");
    if (!lv.lose.length) err.push("Level " + lv.id + " tanpa syarat kalah.");
    if (!lv.boss?.name) err.push("Level " + lv.id + " tanpa bos.");
    if (!bookIds.has(lv.rewards.bookId)) err.push("Buku level " + lv.id + " tidak ada.");
  }
  for (let i = 1; i <= 5; i++) if (!ids.has(i)) err.push("Level " + i + " hilang.");
  return err;
}

export function cellHardness(kind: CellKind): number {
  if (kind === "soil") return 0.32;
  if (kind === "clay") return 0.48;
  if (kind === "rock") return 0.7;
  if (kind === "hard") return 1.05;
  if (kind === "gas") return 0.38;
  if (kind === "crystal") return 0.28;
  if (kind === "chest") return 0.4;
  return 99;
}

export function isSolid(kind: CellKind): boolean {
  return kind !== "air";
}

export function isDiggable(kind: CellKind): boolean {
  return kind === "soil" || kind === "clay" || kind === "rock" || kind === "hard" || kind === "gas" || kind === "crystal" || kind === "chest";
}
