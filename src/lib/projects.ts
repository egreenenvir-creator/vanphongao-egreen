import { addDays, diffDays } from "./time";
import type { Cost, Deal, Payment, Project, Schedule, Stage, SubTask, Task, TASK_CATEGORIES } from "./types";

/* ---------------- Mẫu quy trình ----------------
   Các bước chỉ là gợi ý ban đầu; sau khi tạo dự án có thể thêm, sửa, xoá từng việc. */

export interface Template {
  id: string;
  name: string;
  category: (typeof TASK_CATEGORIES)[number];
  stages: { name: string; tasks: string[] }[];
}

export const TEMPLATES: Template[] = [
  {
    id: "gpmt",
    name: "Giấy phép môi trường",
    category: "Hồ sơ pháp lý môi trường",
    stages: [
      {
        name: "Chuẩn bị hồ sơ",
        tasks: ["Thu thập giấy tờ pháp lý của khách hàng", "Khảo sát hiện trạng nhà máy", "Lấy mẫu, đo đạc hiện trạng", "Viết báo cáo đề xuất cấp phép"],
      },
      { name: "Nộp và thẩm định", tasks: ["Khách hàng ký, đóng dấu hồ sơ", "Nộp hồ sơ cho cơ quan nhà nước", "Theo dõi lịch kiểm tra, họp thẩm định"] },
      { name: "Chỉnh sửa", tasks: ["Chỉnh sửa theo ý kiến thẩm định", "Nộp lại hồ sơ hoàn thiện"] },
      { name: "Bàn giao", tasks: ["Nhận giấy phép", "Bàn giao hồ sơ cho khách hàng"] },
    ],
  },
  {
    id: "dkmt",
    name: "Đăng ký môi trường",
    category: "Hồ sơ pháp lý môi trường",
    stages: [
      { name: "Chuẩn bị hồ sơ", tasks: ["Thu thập thông tin cơ sở", "Lập nội dung đăng ký môi trường"] },
      { name: "Nộp hồ sơ", tasks: ["Khách hàng ký, đóng dấu", "Nộp hồ sơ và theo dõi tiếp nhận"] },
      { name: "Bàn giao", tasks: ["Bàn giao hồ sơ cho khách hàng"] },
    ],
  },
  {
    id: "quan-trac",
    name: "Quan trắc và báo cáo môi trường",
    category: "Quan trắc môi trường",
    stages: [
      { name: "Lên kế hoạch", tasks: ["Chốt vị trí, thông số quan trắc", "Hẹn lịch lấy mẫu với khách hàng"] },
      { name: "Lấy mẫu và phân tích", tasks: ["Lấy mẫu tại hiện trường", "Nhận kết quả phân tích", "So sánh kết quả với quy chuẩn"] },
      { name: "Lập báo cáo", tasks: ["Viết báo cáo", "Khách hàng ký, nộp báo cáo"] },
    ],
  },
  {
    id: "htxl",
    name: "Thiết kế, thi công hệ thống xử lý",
    category: "Thiết kế & thi công",
    stages: [
      { name: "Khảo sát và thiết kế", tasks: ["Khảo sát hiện trạng, lấy số liệu đầu vào", "Tính toán công nghệ", "Lập bản vẽ thiết kế", "Duyệt thiết kế"] },
      { name: "Báo giá và hợp đồng", tasks: ["Lập báo giá", "Duyệt báo giá", "Ký hợp đồng"] },
      { name: "Thi công", tasks: ["Đặt mua vật tư, thiết bị", "Thi công xây dựng", "Lắp đặt thiết bị, đường ống, điện"] },
      { name: "Vận hành thử", tasks: ["Vận hành thử, nuôi vi sinh", "Lấy mẫu kiểm tra nước đầu ra"] },
      { name: "Nghiệm thu, bàn giao", tasks: ["Nghiệm thu với khách hàng", "Đào tạo vận hành, bàn giao hồ sơ"] },
    ],
  },
];

/** Chia đều hạn của n việc trong khoảng thời gian dự án; việc cuối trùng hạn dự án */
export function spreadDates(start: string | undefined, due: string | undefined, n: number): (string | undefined)[] {
  if (!start || !due || due < start) return Array.from({ length: n }, () => undefined);
  const span = diffDays(start, due);
  return Array.from({ length: n }, (_, i) => addDays(start, Math.round((span * (i + 1)) / n)));
}

/* ---------------- Tính tiến độ ---------------- */

export function byStep(a: Task, b: Task): number {
  return (a.order ?? 1e9) - (b.order ?? 1e9) || a.createdAt.localeCompare(b.createdAt);
}

function average(tasks: Task[]): number {
  if (!tasks.length) return 0;
  // Làm tròn xuống để chỉ báo 100% khi mọi việc đã xong
  return Math.floor(tasks.reduce((n, t) => n + (t.status === "done" ? 100 : Math.min(99, t.progress)), 0) / tasks.length);
}

export interface StageStats extends Stage {
  tasks: Task[];
  progress: number;
}

export interface ProjectStats {
  stages: StageStats[];
  total: number;
  done: number;
  overdue: number;
  progress: number;
  /** % thời gian đã trôi qua, để so với tiến độ thực tế */
  expected?: number;
  schedule?: Schedule;
  /** Việc chưa xong đầu tiên theo thứ tự quy trình */
  next?: Task;
}

/** Lệch dưới 10 điểm % so với thời gian đã qua thì vẫn coi là đúng lịch */
const SCHEDULE_MARGIN = 10;

function schedule(p: Project, progress: number, expected: number | undefined, today: string): Schedule | undefined {
  if (p.status !== "active") return undefined;
  if (p.dueDate && p.dueDate < today && progress < 100) return "late";
  if (expected === undefined) return undefined;
  if (p.startDate! > today) return "waiting";
  if (progress < expected - SCHEDULE_MARGIN) return "late";
  return progress > expected + SCHEDULE_MARGIN ? "early" : "ontrack";
}

export function projectStats(p: Project, all: Task[], today: string): ProjectStats {
  const mine = all.filter((t) => t.projectId === p.id);
  const stages = p.stages.map((s) => {
    const tasks = mine.filter((t) => t.stageId === s.id).sort(byStep);
    return { ...s, tasks, progress: average(tasks) };
  });
  let expected: number | undefined;
  if (p.status === "active" && p.startDate && p.dueDate && p.dueDate > p.startDate) {
    const r = diffDays(p.startDate, today) / diffDays(p.startDate, p.dueDate);
    expected = Math.round(Math.max(0, Math.min(1, r)) * 100);
  }
  const progress = average(mine);
  return {
    stages,
    total: mine.length,
    done: mine.filter((t) => t.status === "done").length,
    overdue: mine.filter((t) => t.status !== "done" && t.dueDate && t.dueDate < today).length,
    progress,
    expected,
    schedule: schedule(p, progress, expected, today),
    next: stages.flatMap((s) => s.tasks).find((t) => t.status !== "done"),
  };
}

export function paymentTotals(payments: Payment[]) {
  const sum = (l: Payment[]) => l.reduce((n, x) => n + (x.amount ?? 0), 0);
  return { total: sum(payments), paid: sum(payments.filter((x) => x.paidAt)) };
}

export function costTotal(p: Project): number {
  return (p.costs ?? []).reduce((n: number, c: Cost) => n + c.amount, 0);
}

/** Giá trị hợp đồng: lấy từ hợp đồng gắn với dự án, chưa có thì cộng các đợt thanh toán */
export function contractValue(p: Project, deals: Deal[]): number {
  const signed = deals.filter((d) => d.projectId === p.id && d.stage === "signed" && d.value);
  return signed.length ? signed.reduce((n, d) => n + d.value!, 0) : paymentTotals(p.payments).total;
}

/** Tiến độ của một việc theo số việc nhỏ đã xong */
export function checklistProgress(list: SubTask[]): number {
  return list.length ? Math.floor((list.filter((x) => x.done).length / list.length) * 100) : 0;
}

/* ---------------- Dự án cần chú ý ----------------
   Chấm điểm từng dấu hiệu rủi ro; lý do nặng nhất đứng trước. */

export function attention(p: Project, st: ProjectStats, today: string): { score: number; reasons: string[] } {
  const found: { score: number; text: string }[] = [];
  if (p.status === "active") {
    if (p.dueDate && p.dueDate < today && st.progress < 100) {
      const n = diffDays(p.dueDate, today);
      found.push({ score: 100 + n, text: `Quá hạn dự án ${n} ngày` });
    }
    if (st.overdue) found.push({ score: 10 + st.overdue * 5, text: `${st.overdue} việc trễ hạn` });
    if (st.schedule === "late" && st.expected !== undefined) {
      const lag = st.expected - st.progress;
      if (lag > 0) found.push({ score: 10 + lag, text: `Chậm ${lag}% so với kế hoạch` });
    }
    const unpaid = p.payments.filter((x) => !x.paidAt && x.dueDate && x.dueDate < today).length;
    if (unpaid) found.push({ score: 10 + unpaid * 5, text: `${unpaid} đợt thu tiền quá hạn` });
    if (p.budget) {
      const used = Math.round((costTotal(p) / p.budget) * 100);
      if (used >= 90) found.push({ score: used > 100 ? 45 : 20, text: `Đã chi ${used}% dự toán` });
    }
  }
  found.sort((a, b) => b.score - a.score);
  return { score: found.reduce((n, x) => n + x.score, 0), reasons: found.map((x) => x.text) };
}

/* ---------------- Biểu đồ Gantt ---------------- */

export interface Span {
  start: string;
  end: string;
  /** Ngày bắt đầu do app suy ra từ việc liền trước */
  guessed: boolean;
}

/** Khoảng thời gian của từng việc; việc chưa đặt ngày bắt đầu thì nối tiếp hạn của việc liền trước */
export function taskSpans(p: Project, st: ProjectStats): Map<string, Span> {
  const out = new Map<string, Span>();
  let prev = p.startDate;
  for (const t of st.stages.flatMap((s) => s.tasks)) {
    if (!t.dueDate) continue;
    const from = t.startDate ?? (prev && prev !== p.startDate ? addDays(prev, 1) : prev) ?? t.dueDate;
    out.set(t.id, { start: from > t.dueDate ? t.dueDate : from, end: t.dueDate, guessed: !t.startDate });
    prev = t.dueDate;
  }
  return out;
}
