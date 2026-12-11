import { isHM } from "./time";
import { USER_IDS, isUserId, type UserId } from "./types";

export function parseAmount(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v) && v >= 0) return Math.round(v);
  if (typeof v === "string" && v.trim()) {
    const digits = v.replace(/[^\d]/g, "");
    if (digits) return Number(digits);
  }
  return undefined;
}

export function parseParticipants(v: unknown, fallback: UserId): UserId[] {
  if (!Array.isArray(v)) return [fallback];
  const list = USER_IDS.filter((id) => v.some((x) => isUserId(x) && x === id));
  return list.length ? list : [fallback];
}

export function validTimes(start: unknown, end: unknown): { start?: string; end?: string; error?: string } {
  const s = isHM(start) ? start : undefined;
  const e = isHM(end) && s ? end : undefined;
  if (s && e && e <= s) return { error: "Giờ kết thúc phải sau giờ bắt đầu." };
  return { start: s, end: e };
}
