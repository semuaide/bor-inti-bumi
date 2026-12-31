import { BOOKS } from "../game/defs";

export const SAVE_KEY = "semuaide_bor_inti_bumi_v1";

export function catalogBookId(id: string): string {
  const book = BOOKS.find((b) => b.id === id || String(b.portalId) === id);
  return book ? String(book.portalId) : id;
}

export function catalogBookIds(ids: string[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    const next = catalogBookId(String(id));
    if (!out.includes(next)) out.push(next);
  }
  return out;
}
export type Quality = "auto" | "low" | "medium" | "high";
export interface Settings {
  music: boolean;
  sfx: boolean;
  vibration: boolean;
  leftHanded: boolean;
  quality: Quality;
  reduceMotion: boolean;
}
export interface SaveData {
  version: 1;
  lastSaved: number;
  unlockedLevels: number[];
  levels: Record<string, { stars: number; bestScore: number; wins: number; lossStreak: number }>;
  currency: { coins: number };
  upgrades: Record<string, number>;
  unlockedBookIds: string[];
  synopsisCards: Record<string, number>;
  portalBookIds: string[];
  daily: Record<string, never>;
  settings: Settings;
  rewardedRunIds: string[];
  adaptive: { skill: number; winStreak: number; lossStreak: number; runs: number; wins: number };
}
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export function defaultSave(): SaveData {
  return {
    version: 1,
    lastSaved: 0,
    unlockedLevels: [1],
    levels: {},
    currency: { coins: 0 },
    upgrades: { bor: 0, tangki: 0, lambung: 0, bom: 0 },
    unlockedBookIds: [],
    synopsisCards: {},
    portalBookIds: [],
    daily: {},
    settings: { music: true, sfx: true, vibration: true, leftHanded: false, quality: "auto", reduceMotion: false },
    rewardedRunIds: [],
    adaptive: { skill: 0.35, winStreak: 0, lossStreak: 0, runs: 0, wins: 0 },
  };
}

export function browserStore(): KV | null {
  try {
    const s = window.localStorage;
    s.getItem(SAVE_KEY);
    return s;
  } catch {
    return null;
  }
}

export class SaveStore {
  data: SaveData;
  notice: string | null = null;
  memory = false;
  constructor(private kv: KV | null = browserStore()) {
    this.data = this.load();
  }
  private load(): SaveData {
    const base = defaultSave();
    if (!this.kv) {
      this.memory = true;
      this.notice = "Penyimpanan tidak tersedia. Progres hanya bertahan selama halaman terbuka.";
      return base;
    }
    let raw: string | null = null;
    try {
      raw = this.kv.getItem(SAVE_KEY);
      if (!raw) return base;
      const p = JSON.parse(raw);
      if (!p || typeof p !== "object" || p.version !== 1 || !Array.isArray(p.unlockedLevels)) throw new Error("rusak");
      return {
        ...base,
        ...p,
        currency: { ...base.currency, ...p.currency },
        upgrades: { ...base.upgrades, ...p.upgrades },
        settings: { ...base.settings, ...p.settings },
        adaptive: { ...base.adaptive, ...p.adaptive },
        synopsisCards: { ...base.synopsisCards, ...p.synopsisCards },
        portalBookIds: catalogBookIds(Array.isArray(p.portalBookIds) ? p.portalBookIds.map(String) : []),
        unlockedBookIds: Array.isArray(p.unlockedBookIds) ? p.unlockedBookIds : [],
        rewardedRunIds: Array.isArray(p.rewardedRunIds) ? p.rewardedRunIds : [],
      };
    } catch {
      try {
        if (raw) this.kv.setItem(SAVE_KEY + "_cadangan", raw);
      } catch {
        /* abaikan */
      }
      this.notice = "Data simpanan rusak. Salinannya diamankan dan progres dimulai ulang.";
      return base;
    }
  }
  save() {
    this.data.lastSaved = Date.now();
    try {
      this.kv?.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      this.notice = "Progres gagal disimpan di perangkat ini.";
    }
  }
  reset() {
    const settings = this.data.settings;
    try {
      this.kv?.removeItem(SAVE_KEY);
    } catch {
      /* abaikan */
    }
    this.data = { ...defaultSave(), settings };
    this.save();
  }
}

export function levelRec(s: SaveData, id: number) {
  return (s.levels[String(id)] ??= { stars: 0, bestScore: 0, wins: 0, lossStreak: 0 });
}
