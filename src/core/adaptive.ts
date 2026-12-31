import type { SaveData } from "./save";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface AdaptResult {
  dir: "up" | "down" | "same";
  title: string;
  sub: string;
}

export function challengeMul(skill: number): number {
  return 0.82 + clamp(skill, 0, 1) * 0.36;
}

export function helpMul(save: SaveData): number {
  const streak = save.adaptive.lossStreak;
  if (streak >= 3) return 0.72;
  if (streak >= 2) return 0.82;
  if (save.adaptive.skill < 0.28) return 0.88;
  return challengeMul(save.adaptive.skill);
}

export function recordRun(save: SaveData, win: boolean, progress: number, perf: number): AdaptResult {
  const a = save.adaptive;
  a.runs++;
  const before = a.skill;
  let dir: AdaptResult["dir"] = "same";
  let title = "";
  let sub = "";
  if (win) {
    a.wins++;
    a.winStreak++;
    a.lossStreak = 0;
    if (perf >= 0.55 || a.winStreak >= 2) {
      a.skill = clamp(a.skill + 0.06 + perf * 0.04, 0, 1);
      dir = a.skill > before + 0.001 ? "up" : "same";
      title = "Tantangan naik";
      sub = "Kamu mengebor dengan mantap. Lapisan berikutnya sedikit lebih galak.";
    } else {
      a.skill = clamp(a.skill + 0.02, 0, 1);
      title = "Inti tercapai";
      sub = "Ritmemu pas. Lanjutkan dengan tenang.";
    }
  } else {
    a.lossStreak++;
    a.winStreak = 0;
    if (a.lossStreak >= 2 || progress < 0.35) {
      a.skill = clamp(a.skill - (a.lossStreak >= 2 ? 0.1 : 0.06), 0, 1);
      dir = a.skill < before - 0.001 ? "down" : "same";
      title = "Bantuan ringan";
      sub = a.lossStreak >= 2 ? "Kalah beruntun. Bahan bakar dan lambung dibantu sedikit di percobaan berikutnya." : "Tantangan dilonggarkan sedikit. Coba lagi.";
    } else {
      a.skill = clamp(a.skill - 0.02, 0, 1);
      title = "Hampir sampai";
      sub = "Sedikit lagi. Setiap turun membuatmu lebih hafal jalurnya.";
    }
  }
  return { dir, title, sub };
}
