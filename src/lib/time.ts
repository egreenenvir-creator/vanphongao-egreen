// Ngày giờ theo múi giờ Việt Nam. Ngày dạng "YYYY-MM-DD", thời điểm dạng ISO.

export const TZ = "Asia/Ho_Chi_Minh";

const dayFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const hmFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function todayISO(d: Date = new Date()): string {
  return dayFmt.format(d);
}

export function dayOf(ts: string): string {
  return dayFmt.format(new Date(ts));
}

export function timeOf(ts: string): string {
  return hmFmt.format(new Date(ts));
}

export function nowHM(d: Date = new Date()): string {
  return hmFmt.format(d);
}

function asUTC(iso: string): Date {
  return new Date(iso + "T00:00:00Z");
}

export function addDays(iso: string, n: number): string {
  const d = asUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Số ngày từ a đến b (b - a) */
export function diffDays(a: string, b: string): number {
  return Math.round((asUTC(b).getTime() - asUTC(a).getTime()) / 86400000);
}

export function isISODate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(asUTC(v).getTime());
}

export function isHM(v: unknown): v is string {
  return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

export function fmtDate(iso?: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function fmtDateShort(iso?: string): string {
  if (!iso) return "";
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

const WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
export const WEEKDAYS_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export function weekdayVN(iso: string): string {
  return WEEKDAYS[asUTC(iso).getUTCDay()];
}

/** Thứ trong tuần, tính từ Thứ Hai = 0 */
export function weekdayIndexMon(iso: string): number {
  return (asUTC(iso).getUTCDay() + 6) % 7;
}

export function longDate(iso: string): string {
  return `${weekdayVN(iso)}, ${fmtDate(iso)}`;
}

export function fmtDateTime(ts: string): string {
  return `${timeOf(ts)} ${fmtDateShort(dayOf(ts))}`;
}

export function relativeTime(ts: string, now: Date = new Date()): string {
  const sec = Math.round((now.getTime() - new Date(ts).getTime()) / 1000);
  if (sec < 60) return "vừa xong";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} phút trước`;
  const today = todayISO(now);
  const day = dayOf(ts);
  if (day === today) return `${Math.floor(min / 60)} giờ trước`;
  if (diffDays(day, today) === 1) return `hôm qua, ${timeOf(ts)}`;
  return fmtDateTime(ts);
}

export type DueTone = "over" | "today" | "soon" | "later";

export function dueInfo(iso: string, today: string): { text: string; tone: DueTone } {
  const n = diffDays(today, iso);
  if (n < 0) return { text: `Quá hạn ${-n} ngày`, tone: "over" };
  if (n === 0) return { text: "Hạn hôm nay", tone: "today" };
  if (n === 1) return { text: "Hạn ngày mai", tone: "soon" };
  if (n <= 7) return { text: `Còn ${n} ngày`, tone: "soon" };
  return { text: `Hạn ${fmtDateShort(iso)}`, tone: "later" };
}

export function greeting(hm: string): string {
  const h = Number(hm.slice(0, 2));
  if (h < 11) return "Chào buổi sáng";
  if (h < 14) return "Chào buổi trưa";
  if (h < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

export function fmtMoney(n?: number): string {
  if (n === undefined || n === null || isNaN(n)) return "";
  return new Intl.NumberFormat("vi-VN").format(n) + " đ";
}

/** Thêm dấu chấm hàng nghìn khi đang gõ số tiền */
export function digits(v: string): string {
  const d = v.replace(/\D/g, "");
  return d ? new Intl.NumberFormat("vi-VN").format(Number(d)) : "";
}

export function monthLabel(year: number, month: number): string {
  return `Tháng ${month}/${year}`;
}
