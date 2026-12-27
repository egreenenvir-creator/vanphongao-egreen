import { addDays, diffDays } from "./time";
import type { Cost, Deal, Payment, Project, Schedule, Stage, SubTask, Task, TASK_CATEGORIES } from "./types";

/* ---------------- Mẫu quy trình ----------------
   Bản nháp để Egreen góp ý. Số ngày là ngày lịch, dùng để chia hạn khi tạo dự án;
   chỉ mục có `rule` là thời hạn theo quy định, còn lại là ước tính.
   Quy định về môi trường đổi từ 01/3/2027 (Luật 46/2026/QH16): rà lại các mục `rule` khi có nghị định hướng dẫn. */

export interface TemplateStep {
  title: string;
  days: number;
  /** Kết quả cần có thì mới coi là xong */
  out: string;
  /** Thời hạn hoặc yêu cầu theo quy định */
  rule?: string;
  /** Việc nhỏ tạo sẵn */
  sub?: string[];
}

export interface Template {
  id: string;
  name: string;
  category: (typeof TASK_CATEGORIES)[number];
  stages: { name: string; tasks: TemplateStep[] }[];
}

export const TEMPLATES: Template[] = [
  {
    id: "gpmt",
    name: "Giấy phép môi trường",
    category: "Hồ sơ pháp lý môi trường",
    stages: [
      {
        name: "Khảo sát, thu thập",
        tasks: [
          { title: "Rà soát đối tượng và cơ quan cấp phép", days: 3, out: "Kết luận dự án cần giấy phép hay chỉ đăng ký môi trường, nộp ở đâu" },
          {
            title: "Thu thập giấy tờ pháp lý của khách hàng",
            days: 7,
            out: "Đủ bộ giấy tờ bản sao",
            sub: ["Giấy đăng ký doanh nghiệp", "Quyết định phê duyệt ĐTM hoặc hồ sơ môi trường cũ", "Giấy tờ đất hoặc hợp đồng thuê", "Bản vẽ hoàn công công trình xử lý", "Hợp đồng thu gom chất thải"],
          },
          { title: "Khảo sát hiện trạng nhà máy", days: 3, out: "Biên bản khảo sát, ảnh và sơ đồ các nguồn thải" },
          { title: "Lấy mẫu, đo đạc hiện trạng", days: 14, out: "Phiếu kết quả phân tích" },
        ],
      },
      {
        name: "Lập hồ sơ",
        tasks: [
          { title: "Viết báo cáo đề xuất cấp phép", days: 15, out: "Bản thảo báo cáo đúng mẫu áp dụng cho dự án" },
          { title: "Duyệt nội bộ báo cáo", days: 2, out: "Lãnh đạo duyệt bản cuối" },
          { title: "Khách hàng ký, đóng dấu hồ sơ", days: 3, out: "Hồ sơ đã ký và bản scan" },
        ],
      },
      {
        name: "Nộp và thẩm định",
        tasks: [
          { title: "Nộp hồ sơ và phí thẩm định", days: 2, out: "Phiếu tiếp nhận có ngày hẹn trả kết quả" },
          {
            title: "Theo dõi thẩm định, đoàn kiểm tra",
            days: 30,
            out: "Văn bản kết luận hoặc yêu cầu chỉnh sửa",
            rule: "Cấp tỉnh tối đa 30 ngày, cấp Bộ 32 ngày kể từ khi hồ sơ hợp lệ; 15 ngày nếu không phải vận hành thử nghiệm",
          },
        ],
      },
      {
        name: "Chỉnh sửa",
        tasks: [
          { title: "Chỉnh sửa theo ý kiến thẩm định", days: 10, out: "Báo cáo đã sửa và bảng giải trình", rule: "Phải hoàn thiện trong 12 tháng" },
          { title: "Nộp lại, chờ cấp phép", days: 10, out: "Hồ sơ hoàn thiện được tiếp nhận", rule: "Cấp tỉnh tối đa 10 ngày, cấp Bộ 15 ngày sau khi nộp lại" },
        ],
      },
      {
        name: "Bàn giao",
        tasks: [
          { title: "Nhận giấy phép, kiểm tra nội dung", days: 2, out: "Giấy phép môi trường bản chính" },
          { title: "Bàn giao, đặt lịch nhắc định kỳ", days: 2, out: "Biên bản bàn giao; lịch nhắc quan trắc, báo cáo năm và ngày hết hạn giấy phép" },
        ],
      },
    ],
  },
  {
    id: "dkmt",
    name: "Đăng ký môi trường",
    category: "Hồ sơ pháp lý môi trường",
    stages: [
      {
        name: "Chuẩn bị hồ sơ",
        tasks: [
          {
            title: "Rà soát đối tượng và nơi đăng ký",
            days: 2,
            out: "Kết luận đăng ký cấp xã, cấp tỉnh hay được miễn",
            rule: "Đăng ký cấp tỉnh khi xả từ 50 m³ nước thải/ngày hoặc 20.000 m³ khí thải/giờ, dưới mức đó đăng ký ở xã (áp dụng đến 28/02/2027)",
          },
          {
            title: "Thu thập thông tin cơ sở",
            days: 5,
            out: "Đủ số liệu để điền văn bản đăng ký",
            sub: ["Giấy đăng ký doanh nghiệp", "Quyết định phê duyệt ĐTM, nếu có", "Công suất, nguyên liệu, hoá chất", "Loại và lượng chất thải"],
          },
          { title: "Khảo sát cơ sở", days: 2, out: "Ảnh và danh sách nguồn thải" },
          { title: "Lập văn bản đăng ký môi trường", days: 5, out: "Văn bản theo Mẫu số 47" },
        ],
      },
      {
        name: "Nộp hồ sơ",
        tasks: [
          { title: "Khách hàng ký, đóng dấu", days: 3, out: "Hồ sơ đã ký và bản scan" },
          { title: "Nộp hồ sơ", days: 2, out: "Giấy biên nhận" },
          { title: "Theo dõi tiếp nhận, bổ sung nếu có", days: 10, out: "Xác nhận đã tiếp nhận đăng ký" },
        ],
      },
      {
        name: "Bàn giao",
        tasks: [{ title: "Bàn giao, đặt lịch nhắc báo cáo năm", days: 2, out: "Biên bản bàn giao và lịch nhắc trước 15/01" }],
      },
    ],
  },
  {
    id: "quan-trac",
    name: "Quan trắc và báo cáo môi trường",
    category: "Quan trắc môi trường",
    stages: [
      {
        name: "Lên kế hoạch",
        tasks: [
          { title: "Chốt vị trí, thông số, tần suất theo giấy phép", days: 2, out: "Kế hoạch lấy mẫu của kỳ này" },
          { title: "Hẹn lịch, chuẩn bị người và dụng cụ", days: 3, out: "Lịch đã được khách hàng xác nhận" },
        ],
      },
      {
        name: "Lấy mẫu và phân tích",
        tasks: [
          { title: "Lấy mẫu tại hiện trường", days: 2, out: "Biên bản lấy mẫu có chữ ký khách hàng" },
          { title: "Nhận kết quả phân tích", days: 10, out: "Phiếu kết quả phân tích" },
          { title: "So sánh kết quả với quy chuẩn", days: 2, out: "Bảng so sánh; báo ngay cho khách hàng nếu có chỉ tiêu vượt" },
        ],
      },
      {
        name: "Báo cáo kỳ quan trắc",
        tasks: [
          { title: "Viết báo cáo kết quả quan trắc", days: 4, out: "Báo cáo đã duyệt nội bộ" },
          { title: "Khách hàng ký, bàn giao báo cáo", days: 3, out: "Báo cáo đã ký và bản scan" },
        ],
      },
      {
        name: "Báo cáo năm (kỳ cuối năm)",
        tasks: [
          { title: "Lập báo cáo công tác bảo vệ môi trường", days: 5, out: "Báo cáo cho kỳ 01/01 đến 31/12" },
          {
            title: "Nộp báo cáo năm",
            days: 2,
            out: "Xác nhận đã nộp",
            rule: "Trước 15/01 năm sau; chủ hạ tầng khu, cụm công nghiệp trước 20/01",
          },
        ],
      },
    ],
  },
  {
    id: "htxl",
    name: "Thiết kế, thi công hệ thống xử lý",
    category: "Thiết kế & thi công",
    stages: [
      {
        name: "Khảo sát, phương án",
        tasks: [
          { title: "Khảo sát hiện trạng, lấy số liệu đầu vào", days: 3, out: "Lưu lượng, mặt bằng, yêu cầu đầu ra" },
          { title: "Lấy mẫu nước thải, khí thải đầu vào", days: 7, out: "Phiếu kết quả phân tích" },
          { title: "Tính toán, chọn phương án công nghệ", days: 7, out: "Bảng tính và sơ đồ công nghệ" },
        ],
      },
      {
        name: "Báo giá và hợp đồng",
        tasks: [
          { title: "Lập dự toán, báo giá", days: 5, out: "Bảng dự toán và báo giá" },
          { title: "Duyệt báo giá", days: 2, out: "Lãnh đạo duyệt trước khi gửi" },
          { title: "Ký hợp đồng, nhận tạm ứng", days: 10, out: "Hợp đồng đã ký, đã nhận tạm ứng" },
        ],
      },
      {
        name: "Thiết kế chi tiết",
        tasks: [
          { title: "Lập bản vẽ thi công", days: 14, out: "Bộ bản vẽ công nghệ, xây dựng, điện" },
          { title: "Khách hàng duyệt thiết kế", days: 5, out: "Bản vẽ có chữ ký duyệt" },
        ],
      },
      {
        name: "Thi công",
        tasks: [
          { title: "Đặt mua vật tư, thiết bị", days: 30, out: "Thiết bị về công trình, đủ chứng từ" },
          { title: "Thi công xây dựng bể, móng", days: 30, out: "Biên bản nghiệm thu phần xây dựng, thử kín nước" },
          { title: "Lắp đặt thiết bị, đường ống, điện", days: 20, out: "Biên bản nghiệm thu lắp đặt" },
          { title: "Chạy thử không tải", days: 3, out: "Biên bản chạy thử từng thiết bị" },
        ],
      },
      {
        name: "Vận hành thử",
        tasks: [
          { title: "Vận hành có tải, nuôi vi sinh", days: 30, out: "Nhật ký vận hành, hệ thống chạy ổn định" },
          {
            title: "Lấy mẫu kiểm tra đầu ra",
            days: 10,
            out: "Phiếu kết quả đạt quy chuẩn",
            rule: "Nếu giấy phép có yêu cầu vận hành thử nghiệm: báo cơ quan cấp phép trước ít nhất 10 ngày, kéo dài tối đa 6 tháng. Từ 01/3/2027 bỏ thủ tục này, thay bằng quan trắc kiểm chứng",
          },
        ],
      },
      {
        name: "Nghiệm thu, bàn giao",
        tasks: [
          { title: "Nghiệm thu với khách hàng", days: 3, out: "Biên bản nghiệm thu" },
          { title: "Đào tạo vận hành, bàn giao hồ sơ", days: 3, out: "Sổ tay vận hành, bản vẽ hoàn công, phiếu bảo hành" },
          { title: "Quyết toán, thu tiền đợt cuối", days: 7, out: "Hồ sơ quyết toán, đã thu đủ tiền" },
        ],
      },
    ],
  },
];

export function templateDays(t: Template): number {
  return t.stages.flatMap((s) => s.tasks).reduce((n, x) => n + x.days, 0);
}

/** Mô tả của việc tạo từ mẫu */
export function stepNote(s: TemplateStep): string {
  return `Kết quả cần có: ${s.out}.${s.rule ? `\nTheo quy định: ${s.rule}.` : ""}`;
}

/** Chia hạn trong khoảng thời gian dự án theo tỉ lệ số ngày của từng bước; bước cuối trùng hạn dự án */
export function spreadDates(start: string | undefined, due: string | undefined, days: number[]): (string | undefined)[] {
  if (!start || !due || due < start) return days.map(() => undefined);
  const span = diffDays(start, due);
  const total = days.reduce((n, d) => n + d, 0);
  let sum = 0;
  return days.map((d) => addDays(start, Math.round((span * (sum += d)) / total)));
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
