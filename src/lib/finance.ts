import { dealValueFor } from "./deals";
import { contractValue, costTotal } from "./projects";
import type { Report } from "./reports";
import { addDays, dayOf, diffDays, fmtDate } from "./time";
import { COST_KINDS, type CostKind, type Deal, type Project } from "./types";

/* Báo cáo tài chính một trang. Thu tính theo ngày khách trả, chi theo ngày ghi trên khoản chi.
   Chỉ gồm tiền của dự án: chi phí chung của công ty chưa có trong app nên không gọi là lợi nhuận. */

const MONTHS = 12;

export interface Span {
  from: string;
  to: string;
}
export type CompareTo = "ky-truoc" | "nam-truoc";
export const COMPARE: Record<CompareTo, string> = {
  "ky-truoc": "So với kỳ trước",
  "nam-truoc": "So với cùng kỳ năm trước",
};

const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
const inside = (d: string | undefined, s: Span) => !!d && d >= s.from && d <= s.to;

/** Lùi n tháng, giữ nguyên ngày; tháng đích ngắn hơn thì lấy ngày cuối tháng */
export function shiftMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Kỳ báo cáo tính đến hôm nay, và kỳ để so sánh có cùng số ngày đã qua */
export function spans(from: string, to: string, today: string, mode: CompareTo): { now: Span; before: Span } {
  const end = to > today && from <= today ? today : to;
  const now = { from, to: end };
  const monthEnd = (d: string) => addDays(d, 1).endsWith("-01");
  const back = (n: number): Span => ({
    from: shiftMonths(from, -n),
    // Kỳ đã trọn tháng thì so với trọn tháng, kể cả khi hai tháng dài ngắn khác nhau
    to: monthEnd(end) ? addDays(shiftMonths(addDays(end, 1), -n), -1) : shiftMonths(end, -n),
  });
  if (mode === "nam-truoc") return { now, before: back(12) };
  if (from.endsWith("-01") && monthEnd(to)) {
    const months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;
    return { now, before: back(months) };
  }
  return { now, before: { from: addDays(from, -diffDays(from, end) - 1), to: addDays(from, -1) } };
}

/** Ngày dự án bắt đầu có giá trị hợp đồng */
function begins(p: Project, deals: Deal[]): string {
  const signed = deals.filter((d) => d.stage === "signed" && d.signedAt && dealValueFor(d, p.id) > 0).map((d) => d.signedAt!);
  return signed.sort()[0] ?? p.startDate ?? dayOf(p.createdAt);
}

interface Snapshot {
  income: number;
  cost: number;
  net: number;
  kinds: Record<CostKind, number>;
  signed: number;
  owed: number;
  overdue: number;
}

function snapshot(projects: Project[], deals: Deal[], s: Span): Snapshot {
  const pays = projects.flatMap((p) => p.payments);
  const costs = projects.flatMap((p) => p.costs ?? []).filter((c) => inside(c.date, s));
  const income = sum(pays.filter((x) => inside(x.paidAt, s)).map((x) => x.amount ?? 0));
  const cost = sum(costs.map((c) => c.amount));
  const kinds = Object.fromEntries(
    Object.keys(COST_KINDS).map((k) => [k, sum(costs.filter((c) => c.kind === k).map((c) => c.amount))]),
  ) as Record<CostKind, number>;
  return {
    income,
    cost,
    net: income - cost,
    kinds,
    signed: sum(deals.filter((d) => d.stage === "signed" && inside(d.signedAt, s)).map((d) => d.value ?? 0)),
    owed: sum(
      projects
        .filter((p) => begins(p, deals) <= s.to)
        .map((p) => Math.max(0, contractValue(p, deals) - sum(p.payments.filter((x) => x.paidAt && x.paidAt <= s.to).map((x) => x.amount ?? 0)))),
    ),
    overdue: sum(pays.filter((x) => x.dueDate && x.dueDate < s.to && (!x.paidAt || x.paidAt > s.to)).map((x) => x.amount ?? 0)),
  };
}

export interface FinanceRow {
  key: string;
  label: string;
  now: number;
  before: number;
  /** Dòng chi tiết nằm dưới dòng tổng */
  sub?: boolean;
  /** Số tại một ngày, không phải số cộng trong kỳ */
  asOf?: boolean;
  /** Tăng là tốt hay xấu; bỏ trống là không đánh giá */
  up?: "good" | "bad";
}

/** Mức thay đổi: tốt, xấu hay trung tính, và phần trăm khi tính được */
export function change(r: Pick<FinanceRow, "now" | "before" | "up">): { diff: number; pct?: number; tone: "good" | "bad" | "flat" } {
  const diff = r.now - r.before;
  const tone = !diff || !r.up ? "flat" : diff > 0 === (r.up === "good") ? "good" : "bad";
  // Số âm, kỳ trước bằng 0 hoặc tăng quá 10 lần thì phần trăm không giúp hiểu thêm
  const p = r.before > 0 && r.now >= 0 ? Math.round((diff / r.before) * 100) : undefined;
  return { diff, pct: p !== undefined && p < 1000 ? p : undefined, tone };
}

export interface MonthPoint {
  /** 2026-12 */
  key: string;
  income: number;
  cost: number;
  net: number;
  /** Tháng nằm trong kỳ đang xem */
  active: boolean;
}

export interface Indicator {
  label: string;
  value: string;
  note: string;
  bad?: boolean;
}

export interface Finance {
  now: Span;
  before: Span;
  rows: FinanceRow[];
  months: MonthPoint[];
  indicators: Indicator[];
  alerts: { text: string; href?: string; bad?: boolean }[];
}

const pct = (a: number, b: number) => Math.round((a / b) * 100);
const nf = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

/** 185 triệu, 1,2 tỷ; giữ dấu trừ */
export function brief(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 999_500_000) return `${sign}${nf2.format(a / 1e9)} tỷ`;
  if (a >= 100_000) return `${sign}${nf.format(a / 1e6)} triệu`;
  return `${sign}${nf.format(a)} đ`;
}
/** Số tiền theo đơn vị triệu đồng, để bảng gọn */
export const mil = (n: number): string => (n < 0 ? "−" : "") + nf.format(Math.abs(n) / 1e6);

export function buildFinance(data: { projects: Project[]; deals: Deal[] }, from: string, to: string, today: string, mode: CompareTo): Finance {
  const { projects, deals } = data;
  const { now, before } = spans(from, to, today, mode);
  const a = snapshot(projects, deals, now);
  const b = snapshot(projects, deals, before);
  const kinds = (Object.keys(COST_KINDS) as CostKind[])
    .filter((k) => a.kinds[k] || b.kinds[k])
    .sort((x, y) => a.kinds[y] - a.kinds[x] || b.kinds[y] - b.kinds[x]);

  const rows: FinanceRow[] = [
    { key: "income", label: "Thu từ khách hàng", now: a.income, before: b.income, up: "good" },
    { key: "cost", label: "Chi cho dự án", now: a.cost, before: b.cost },
    ...kinds.map((k): FinanceRow => ({ key: k, label: COST_KINDS[k], now: a.kinds[k], before: b.kinds[k], sub: true })),
    { key: "net", label: "Chênh lệch thu chi", now: a.net, before: b.net, up: "good" },
    { key: "signed", label: "Hợp đồng ký mới", now: a.signed, before: b.signed, up: "good" },
    { key: "owed", label: "Còn phải thu cuối kỳ", now: a.owed, before: b.owed, asOf: true },
    { key: "overdue", label: "Trong đó đã quá hạn", now: a.overdue, before: b.overdue, asOf: true, sub: true, up: "bad" },
  ];

  const lastMonth = now.to.slice(0, 7) + "-01";
  const months = Array.from({ length: MONTHS }, (_, i): MonthPoint => {
    const first = shiftMonths(lastMonth, i - MONTHS + 1);
    const end = addDays(shiftMonths(first, 1), -1);
    const s = snapshotFlow(projects, { from: first, to: end > today ? today : end });
    return { key: first.slice(0, 7), ...s, active: end >= now.from && first <= now.to };
  });

  return {
    now,
    before,
    rows,
    months,
    indicators: indicators(projects, deals, now.to, a.owed),
    alerts: alerts(projects, deals, rows, now.to, mode),
  };
}

function snapshotFlow(projects: Project[], s: Span) {
  const income = sum(projects.flatMap((p) => p.payments).filter((x) => inside(x.paidAt, s)).map((x) => x.amount ?? 0));
  const cost = sum(projects.flatMap((p) => p.costs ?? []).filter((c) => inside(c.date, s)).map((c) => c.amount));
  return { income, cost, net: income - cost };
}

function indicators(projects: Project[], deals: Deal[], day: string, owed: number): Indicator[] {
  const year = { from: addDays(shiftMonths(day, -12), 1), to: day };
  const none = "Chưa đủ số liệu";
  const list: Indicator[] = [];

  // Hai chỉ số theo dự toán lấy theo dự án đang mở, theo số liệu hiện tại
  const planned = projects
    .filter((p) => p.status !== "done" && p.budget)
    .map((p) => ({ value: contractValue(p, deals), budget: p.budget!, spent: costTotal(p) }));
  const priced = planned.filter((x) => x.value > 0);
  const value = sum(priced.map((x) => x.value));
  const margin = value - sum(priced.map((x) => Math.max(x.budget, x.spent)));
  list.push({
    label: "Biên lãi gộp dự kiến",
    value: value ? `${pct(margin, value)}%` : none,
    note: value ? `Còn ${brief(margin)} trên ${brief(value)} hợp đồng, sau khi trừ dự toán` : "Cần giá trị hợp đồng và dự toán của dự án đang mở",
    bad: margin < 0,
  });
  const budget = sum(planned.map((x) => x.budget));
  const over = planned.filter((x) => x.spent > x.budget).length;
  list.push({
    label: "Đã chi so với dự toán",
    value: budget ? `${pct(sum(planned.map((x) => x.spent)), budget)}%` : none,
    note: !budget ? "Cần nhập dự toán cho dự án đang mở" : over ? `${over} dự án đã chi vượt dự toán` : `${planned.length} dự án đang mở, chưa dự án nào vượt`,
    bad: over > 0,
  });

  const pays = projects.flatMap((p) => p.payments);
  const due = sum(pays.filter((x) => x.dueDate && x.dueDate <= day).map((x) => x.amount ?? 0));
  const got = sum(pays.filter((x) => x.dueDate && x.dueDate <= day && x.paidAt && x.paidAt <= day).map((x) => x.amount ?? 0));
  list.push({
    label: "Thu được trên số đến hạn",
    value: due ? `${pct(got, due)}%` : none,
    note: due ? `Đã thu ${brief(got)} trong ${brief(due)} đến hạn` : "Chưa có đợt thanh toán nào đến hạn",
  });
  const paid = pays.filter((x) => x.dueDate && inside(x.paidAt, year));
  const wait = paid.length ? Math.round(sum(paid.map((x) => Math.max(0, diffDays(x.dueDate!, x.paidAt!)))) / paid.length) : 0;
  list.push({
    label: "Khách trả chậm trung bình",
    value: paid.length ? `${wait} ngày` : none,
    note: paid.length ? `Tính trên ${paid.length} đợt đã thu trong 12 tháng` : "Chưa có đợt thu nào trong 12 tháng",
  });

  const quoted = deals.filter((d) => inside(d.quoteDate, year));
  const won = quoted.filter((d) => d.stage === "signed").length;
  const lost = quoted.filter((d) => d.stage === "lost").length;
  list.push({
    label: "Tỉ lệ chốt báo giá",
    value: won + lost ? `${pct(won, won + lost)}%` : none,
    note: won + lost ? `${won} báo giá đã ký, ${lost} không thành trong 12 tháng` : "Chưa có báo giá nào có kết quả trong 12 tháng",
  });
  const open = deals.filter((d) => d.stage === "sent");
  list.push({
    label: "Báo giá đang chờ khách",
    value: brief(sum(open.map((d) => d.value ?? 0))),
    note: open.length ? `${open.length} báo giá đã gửi, chưa có trả lời` : "Không có báo giá nào đang chờ",
  });

  const year12 = sum(pays.filter((x) => inside(x.paidAt, year)).map((x) => x.amount ?? 0));
  list.push({
    label: "Việc gối đầu",
    value: year12 ? `${nf.format(owed / (year12 / 12))} tháng` : none,
    note: year12 ? `Còn phải thu ${brief(owed)}, thu bình quân ${brief(year12 / 12)} mỗi tháng` : "Chưa có khoản thu nào trong 12 tháng",
  });

  const share = new Map<string, number>();
  for (const p of projects) {
    const n = sum(p.payments.filter((x) => inside(x.paidAt, year)).map((x) => x.amount ?? 0));
    if (n) share.set(p.client, (share.get(p.client) ?? 0) + n);
  }
  const top = [...share].sort((x, y) => y[1] - x[1])[0];
  const all = sum([...share.values()]);
  list.push({
    label: "Khách hàng lớn nhất",
    value: top ? `${pct(top[1], all)}%` : none,
    note: top ? `${top[0] || "Chưa ghi tên khách"}, trên tổng thu 12 tháng` : "Chưa có khoản thu nào trong 12 tháng",
  });
  return list;
}

function alerts(projects: Project[], deals: Deal[], rows: FinanceRow[], day: string, mode: CompareTo): Finance["alerts"] {
  const out: Finance["alerts"] = [];
  const late = projects
    .flatMap((p) => p.payments.filter((x) => x.amount && x.dueDate && x.dueDate < day && (!x.paidAt || x.paidAt > day)).map((x) => ({ p, x })))
    .sort((a, b) => a.x.dueDate!.localeCompare(b.x.dueDate!));
  if (late.length)
    out.push({
      text: `${late.length} đợt thanh toán quá hạn, tổng ${brief(sum(late.map((l) => l.x.amount!)))}. Trễ lâu nhất là ${late[0].p.name}, ${diffDays(late[0].x.dueDate!, day)} ngày.`,
      href: `/du-an?mo=${late[0].p.id}`,
      bad: true,
    });

  const open = projects.filter((p) => p.status !== "done");
  const over = open.filter((p) => p.budget && costTotal(p) > p.budget).sort((a, b) => costTotal(b) / b.budget! - costTotal(a) / a.budget!);
  if (over.length)
    out.push({ text: `${over[0].name} đã chi ${pct(costTotal(over[0]), over[0].budget!)}% dự toán.`, href: `/du-an?mo=${over[0].id}`, bad: true });

  const upTo = (p: Project) =>
    sum((p.costs ?? []).filter((c) => c.date <= day).map((c) => c.amount)) -
    sum(p.payments.filter((x) => x.paidAt && x.paidAt <= day).map((x) => x.amount ?? 0));
  const front = open.map((p) => ({ p, n: upTo(p) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)[0];
  if (front) out.push({ text: `${front.p.name} đang ứng trước ${brief(front.n)}: đã chi nhiều hơn số khách đã trả.`, href: `/du-an?mo=${front.p.id}` });

  const idle = deals
    .filter((d) => d.stage === "signed" && (!d.signedAt || d.signedAt <= day))
    .map((d) => ({ d, n: (d.value ?? 0) - sum(projects.map((p) => dealValueFor(d, p.id))) }))
    .filter((x) => x.n > 0);
  if (idle.length)
    out.push({
      text: `${brief(sum(idle.map((x) => x.n)))} hợp đồng đã ký nhưng chưa mở dự án, nên chưa tính vào số còn phải thu.`,
      href: idle.length === 1 ? `/khach-hang?xem=hop-dong&hd=${idle[0].d.id}` : "/khach-hang?xem=hop-dong",
    });

  const cost = rows.find((r) => r.key === "cost")!;
  const diff = cost.now - cost.before;
  if (diff) {
    const by = rows
      .filter((r) => r.key in COST_KINDS)
      .map((r) => ({ label: r.label, d: r.now - r.before }))
      .filter((x) => x.d > 0 === diff > 0 && x.d)
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
    out.push({
      text: `Chi dự án ${diff > 0 ? "tăng" : "giảm"} ${brief(Math.abs(diff))} so với ${mode === "ky-truoc" ? "kỳ trước" : "cùng kỳ năm trước"}, nhiều nhất ở mục ${by.label} (${by.d > 0 ? "+" : ""}${brief(by.d)}).`,
    });
  }
  return out;
}

/** Các bảng của báo cáo tài chính, để ghi ra file Excel */
export function financeSheets(f: Finance): { name: string; report: Omit<Report, "id"> }[] {
  const base = { period: true, summary: [], empty: "" };
  return [
    {
      name: "Báo cáo tài chính",
      report: {
        ...base,
        title: "Báo cáo tài chính: so sánh biến động",
        columns: [
          { label: "Chỉ tiêu", kind: "text", width: 34 },
          { label: "Kỳ này", kind: "money", width: 18 },
          { label: "Kỳ so sánh", kind: "money", width: 18 },
          { label: "Thay đổi", kind: "money", width: 18 },
          { label: "Thay đổi %", kind: "pct", width: 12 },
        ],
        rows: f.rows.map((r) => {
          const c = change(r);
          return { cells: [(r.sub ? "    " : "") + r.label, r.now, r.before, c.diff, c.pct], bad: c.tone === "bad" ? 3 : undefined };
        }),
        note: `Kỳ so sánh: ${fmtDate(f.before.from)} đến ${fmtDate(f.before.to)}. ${FINANCE_NOTE}`,
      },
    },
    {
      name: "Xu hướng 12 tháng",
      report: {
        ...base,
        title: "Thu chi 12 tháng",
        columns: [
          { label: "Tháng", kind: "text", width: 14 },
          { label: "Thu", kind: "money", width: 18 },
          { label: "Chi", kind: "money", width: 18 },
          { label: "Chênh lệch", kind: "money", width: 18 },
        ],
        rows: f.months.map((m) => ({ cells: [monthName(m.key), m.income, m.cost, m.net], bad: m.net < 0 ? 3 : undefined })),
        note: FINANCE_NOTE,
      },
    },
    {
      name: "Chỉ số kinh doanh",
      report: {
        ...base,
        title: "Chỉ số kinh doanh",
        columns: [
          { label: "Chỉ số", kind: "text", width: 30 },
          { label: "Giá trị", kind: "text", width: 18 },
          { label: "Diễn giải", kind: "text", width: 70 },
        ],
        rows: f.indicators.map((x) => ({ cells: [x.label, x.value, x.note], bad: x.bad ? 1 : undefined })),
        note: FINANCE_NOTE,
      },
    },
  ];
}

export const monthName = (key: string) => `${key.slice(5)}/${key.slice(0, 4)}`;

export const FINANCE_NOTE =
  "Thu tính theo ngày khách trả, chi tính theo ngày ghi trên khoản chi. Chưa gồm lương, thuê văn phòng và chi phí chung khác của công ty, nên chênh lệch thu chi chưa phải là lợi nhuận.";
