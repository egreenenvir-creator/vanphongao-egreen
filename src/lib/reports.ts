import { contractValue, costTotal, paymentTotals, projectStats } from "./projects";
import { dayOf, diffDays, fmtDate } from "./time";
import { PEOPLE, PROJECT_STATUS, SCHEDULE, type Deal, type Project, type Task } from "./types";

/* Báo cáo dựng thành bảng chung một kiểu, để màn hình, bản in và file Excel luôn khớp nhau. */

export type ReportId = "tien-do" | "dung-han" | "thu-chi";

export type ColKind = "text" | "num" | "pct" | "money" | "date";
export interface Column {
  label: string;
  kind: ColKind;
  /** Độ rộng cột trong Excel, tính bằng số ký tự */
  width: number;
}
export type CellValue = string | number | undefined;
export interface ReportRow {
  cells: CellValue[];
  href?: string;
  /** Vị trí ô cần tô đỏ */
  bad?: number;
}
export interface Report {
  id: ReportId;
  title: string;
  /** Báo cáo tính theo kỳ đã chọn hay theo hiện trạng hôm nay */
  period: boolean;
  summary: { label: string; value: number; kind: ColKind; bad?: boolean }[];
  columns: Column[];
  rows: ReportRow[];
  total?: CellValue[];
  note: string;
  empty: string;
}

export interface ReportData {
  tasks: Task[];
  projects: Project[];
  deals: Deal[];
}

const col = (label: string, kind: ColKind = "text", width = 14): Column => ({ label, kind, width });
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);

export const REPORT_NAMES: Record<ReportId, string> = {
  "tien-do": "Tiến độ dự án",
  "dung-han": "Việc đúng hạn, trễ hạn",
  "thu-chi": "Báo cáo tài chính",
};

export function buildReport(id: ReportId, data: ReportData, from: string, to: string, today: string): Report {
  return id === "tien-do" ? progress(data, today) : id === "dung-han" ? punctual(data, from, to, today) : money(data, from, to);
}

function progress({ tasks, projects }: ReportData, today: string): Report {
  const list = projects
    .filter((p) => p.status !== "done")
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"))
    .map((p) => ({ p, st: projectStats(p, tasks, today) }));
  const late = list.filter((r) => r.st.schedule === "late").length;
  const overdue = sum(list.map((r) => r.st.overdue));
  return {
    id: "tien-do",
    title: "Báo cáo tiến độ dự án",
    period: false,
    summary: [
      { label: "Dự án chưa xong", value: list.length, kind: "num" },
      { label: "Chậm lịch", value: late, kind: "num", bad: late > 0 },
      { label: "Việc trễ hạn", value: overdue, kind: "num", bad: overdue > 0 },
    ],
    columns: [
      col("Mã", "text", 14),
      col("Dự án", "text", 40),
      col("Khách hàng", "text", 28),
      col("Quản lý", "text", 20),
      col("Đã làm", "pct", 10),
      col("Thời gian đã qua", "pct", 16),
      col("Tình trạng", "text", 14),
      col("Việc xong", "num", 11),
      col("Tổng việc", "num", 11),
      col("Việc trễ", "num", 10),
      col("Hạn", "date", 12),
    ],
    rows: list.map(({ p, st }) => ({
      href: `/du-an?mo=${p.id}`,
      bad: st.schedule === "late" ? 6 : undefined,
      cells: [
        p.code,
        p.name,
        p.client,
        PEOPLE[p.managerId].name,
        st.progress,
        st.expected,
        st.schedule ? SCHEDULE[st.schedule] : p.status === "active" ? "Chưa đặt hạn" : PROJECT_STATUS[p.status],
        st.done,
        st.total,
        st.overdue,
        p.dueDate,
      ],
    })),
    note: "Chậm lịch là khi phần đã làm thấp hơn thời gian đã qua trên 10%, hoặc dự án đã quá hạn.",
    empty: "Không có dự án nào đang làm.",
  };
}

function punctual({ tasks, projects }: ReportData, from: string, to: string, today: string): Report {
  const items = tasks.flatMap((t): { t: Task; day?: string; late?: number }[] => {
    if (t.status === "done") {
      const day = t.completedAt && dayOf(t.completedAt);
      if (!day || day < from || day > to) return [];
      return [{ t, day, late: t.dueDate ? Math.max(0, diffDays(t.dueDate, day)) : undefined }];
    }
    return t.dueDate && t.dueDate < today ? [{ t, day: undefined, late: diffDays(t.dueDate, today) }] : [];
  });
  items.sort(
    (a, b) => Number(!!a.day) - Number(!!b.day) || (b.late ?? 0) - (a.late ?? 0) || (b.day ?? "").localeCompare(a.day ?? ""),
  );
  const done = items.filter((x) => x.day);
  const dated = done.filter((x) => x.late !== undefined);
  const onTime = dated.filter((x) => x.late === 0).length;
  const open = items.length - done.length;
  return {
    id: "dung-han",
    title: "Báo cáo việc đúng hạn, trễ hạn",
    period: true,
    summary: [
      { label: "Việc hoàn thành trong kỳ", value: done.length, kind: "num" },
      ...(dated.length ? [{ label: "Hoàn thành đúng hạn", value: Math.round((onTime / dated.length) * 100), kind: "pct" as const }] : []),
      { label: "Đang trễ đến hôm nay", value: open, kind: "num", bad: open > 0 },
    ],
    columns: [
      col("Công việc", "text", 44),
      col("Dự án", "text", 38),
      col("Phụ trách", "text", 20),
      col("Hạn", "date", 12),
      col("Ngày xong", "date", 12),
      col("Kết quả", "text", 18),
      col("Số ngày trễ", "num", 12),
    ],
    rows: items.map(({ t, day, late }) => ({
      href: `/cong-viec?mo=${t.id}`,
      bad: late ? 5 : undefined,
      cells: [
        t.title,
        projects.find((p) => p.id === t.projectId)?.name,
        PEOPLE[t.assigneeId].name,
        t.dueDate,
        day,
        !day ? "Đang trễ" : late === undefined ? "Xong, không đặt hạn" : late ? "Xong trễ" : "Xong đúng hạn",
        late || undefined,
      ],
    })),
    note: "Gồm việc hoàn thành trong kỳ và mọi việc đang trễ đến hôm nay. Tỉ lệ đúng hạn chỉ tính việc có đặt hạn.",
    empty: "Trong kỳ này không có việc hoàn thành, cũng không có việc trễ.",
  };
}

function money({ projects, deals }: ReportData, from: string, to: string): Report {
  const within = (d?: string) => !!d && d >= from && d <= to;
  const list = projects
    .map((p) => {
      const value = contractValue(p, deals);
      const { paid } = paymentTotals(p.payments);
      return {
        p,
        value,
        income: sum(p.payments.filter((x) => within(x.paidAt)).map((x) => x.amount ?? 0)),
        cost: sum((p.costs ?? []).filter((c) => within(c.date)).map((c) => c.amount)),
        owed: Math.max(0, value - paid),
        spent: costTotal(p),
      };
    })
    .filter((r) => r.income || r.cost || r.p.status !== "done" || r.owed)
    .sort((a, b) => a.p.code.localeCompare(b.p.code));
  const total = (k: "value" | "income" | "cost" | "owed" | "spent") => sum(list.map((r) => r[k]));
  const diff = total("income") - total("cost");
  return {
    id: "thu-chi",
    title: "Thu chi theo dự án",
    period: true,
    summary: [
      { label: "Thu trong kỳ", value: total("income"), kind: "money" },
      { label: "Chi trong kỳ", value: total("cost"), kind: "money" },
      { label: "Chênh lệch", value: diff, kind: "money", bad: diff < 0 },
      { label: "Còn phải thu", value: total("owed"), kind: "money" },
    ],
    columns: [
      col("Mã", "text", 14),
      col("Dự án", "text", 40),
      col("Giá trị hợp đồng", "money", 18),
      col("Thu trong kỳ", "money", 16),
      col("Chi trong kỳ", "money", 16),
      col("Chênh lệch", "money", 16),
      col("Còn phải thu", "money", 16),
      col("Tổng đã chi", "money", 16),
      col("Dự toán", "money", 16),
    ],
    rows: list.map((r) => ({
      href: `/du-an?mo=${r.p.id}`,
      bad: r.income < r.cost ? 5 : undefined,
      cells: [r.p.code, r.p.name, r.value || undefined, r.income, r.cost, r.income - r.cost, r.owed, r.spent, r.p.budget],
    })),
    total: ["Tổng cộng", undefined, total("value"), total("income"), total("cost"), diff, total("owed"), total("spent"), undefined],
    note: "Thu tính theo ngày bấm Đã thu, chi tính theo ngày ghi trên khoản chi. Chưa gồm chi phí chung của công ty như lương, thuê văn phòng.",
    empty: "Chưa có dự án nào.",
  };
}

const nf = new Intl.NumberFormat("vi-VN");

export function showCell(v: CellValue, kind: ColKind): string {
  if (v === undefined || v === "") return "";
  if (kind === "date") return fmtDate(String(v));
  if (typeof v !== "number") return v;
  return kind === "pct" ? `${v}%` : nf.format(v);
}
