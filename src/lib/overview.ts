import { paymentTotals } from "./projects";
import { addDays, dayOf, diffDays, fmtDateShort, weekdayIndexMon } from "./time";
import type { Overview, Project, Task } from "./types";

const WEEKS = 8;
const MONTHS = 3;

/** Số liệu toàn công ty cho các biểu đồ trên trang Tổng quan */
export function buildOverview(tasks: Task[], projects: Project[], today: string): Overview {
  const open = tasks.filter((t) => t.status !== "done");
  const due = { late: 0, soon: 0, later: 0, none: 0 };
  for (const t of open) {
    if (!t.dueDate) due.none++;
    else if (t.dueDate < today) due.late++;
    else if (diffDays(today, t.dueDate) <= 7) due.soon++;
    else due.later++;
  }

  const monday = addDays(today, -weekdayIndexMon(today));
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const from = addDays(monday, (i - WEEKS + 1) * 7);
    return { from, to: addDays(from, 6), count: 0 };
  });
  for (const t of tasks) {
    if (t.status !== "done" || !t.completedAt) continue;
    const day = dayOf(t.completedAt);
    const w = weeks.find((x) => day >= x.from && day <= x.to);
    if (w) w.count++;
  }

  // Tiền chưa thu: quá hạn, từng tháng sắp tới, rồi phần còn lại
  const payments = projects.flatMap((p) => p.payments);
  const { total, paid } = paymentTotals(payments);
  const [y, m] = today.split("-").map(Number);
  const months = Array.from({ length: MONTHS }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 + i, 1)).toISOString();
    return { key: d.slice(0, 7), label: `Tháng ${Number(d.slice(5, 7))}`, amount: 0, late: false };
  });
  const late = { key: "late", label: "Quá hạn", amount: 0, late: true };
  const rest = { key: "rest", label: "Sau đó", amount: 0, late: false };
  const undated = { key: "none", label: "Chưa có hạn", amount: 0, late: false };
  for (const x of payments) {
    if (x.paidAt || !x.amount) continue;
    const row = !x.dueDate
      ? undated
      : x.dueDate < today
        ? late
        : (months.find((k) => k.key === x.dueDate!.slice(0, 7)) ?? rest);
    row.amount += x.amount;
  }

  return {
    openTasks: open.length,
    due,
    weeks: weeks.map((w) => ({ label: fmtDateShort(w.from), range: `${fmtDateShort(w.from)} đến ${fmtDateShort(w.to)}`, count: w.count })),
    money: { total, paid, rows: [late, ...months, rest, undated].filter((r) => r.amount > 0 || months.includes(r)) },
  };
}
