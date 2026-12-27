import "server-only";
import { calcDefaults } from "./calc";
import { itemsValue } from "./deals";
import { TEMPLATES, checklistProgress, stepNote } from "./projects";
import { resetDemoChats } from "./chats";
import { isDemo } from "./demo-mode";
import { quoteSheet } from "./sheet";
import { kv } from "./store";
import { addDays, todayISO } from "./time";
import type {
  Activity,
  Approval,
  Calc,
  CalEvent,
  Client,
  CostKind,
  Deal,
  DealItem,
  Message,
  OfficeDoc,
  Payment,
  Post,
  Project,
  Task,
  UserId,
} from "./types";

/* Dữ liệu mẫu của bản demo. Mọi tên khách hàng, số tiền, số văn bản đều là ví dụ tự đặt.
   Ngày tháng tính theo hôm nay để demo lúc nào cũng có việc sắp tới, việc trễ. */

const GD: UserId = "giamdoc";
const PGD: UserId = "phogiamdoc";

const DATA_KEYS = ["tasks", "approvals", "events", "messages", "posts", "activity", "projects", "clients", "deals", "documents", "calcs", "read"];

function build(today: string) {
  const year = today.slice(0, 4);
  const day = (n: number) => addDays(today, n);
  const at = (n: number, hm = "09:00") => new Date(`${day(n)}T${hm}:00+07:00`).toISOString();
  const past = (n: number) => ({ createdAt: at(n), updatedAt: at(n) });

  const clients: Client[] = [
    ["kh1", "Công ty Bao bì Mẫu A", "active", "Sản xuất bao bì giấy", "Khu công nghiệp Ví Dụ 1", "Trần Văn Mẫu", "Phụ trách môi trường"],
    ["kh2", "Công ty Thực phẩm Mẫu B", "active", "Chế biến thực phẩm", "Khu công nghiệp Ví Dụ 2", "Lê Thị Ví Dụ", "Quản đốc nhà máy"],
    ["kh3", "Công ty Dệt nhuộm Mẫu C", "active", "Dệt nhuộm", "Cụm công nghiệp Ví Dụ 3", "Phạm Văn Thử", "Phòng kỹ thuật"],
    ["kh4", "Khách sạn Mẫu D", "lead", "Dịch vụ lưu trú", "Đường Ví Dụ, phường Mẫu", "Hoàng Thị Mẫu", "Hành chính"],
    ["kh5", "Công ty Cơ khí Mẫu E", "lead", "Gia công cơ khí", "Khu công nghiệp Ví Dụ 1", "Đỗ Văn Ví Dụ", "Phó giám đốc"],
  ].map(([id, name, status, industry, address, contact, role], i) => ({
    id,
    code: `KH-00${i + 1}`,
    name,
    status: status as Client["status"],
    industry,
    address,
    contacts: [{ id: `${id}-1`, name: contact, role, phone: `0900 000 00${i + 1}`, email: `lienhe${i + 1}@example.com` }],
    note: "",
    creatorId: PGD,
    ...past(-90 + i * 12),
  }));

  const projects: Project[] = [];
  const tasks: Task[] = [];

  /** Tạo dự án từ mẫu quy trình; done là số việc đã xong, slip là số ngày trễ của việc kế tiếp */
  function project(o: {
    id: string;
    template: string;
    name: string;
    client: string;
    start: number;
    due: number;
    done: number;
    manager: UserId;
    next: number;
    payments: [string, number, number, boolean][];
    budget: number;
    costs: [string, CostKind, number, number][];
    /** Việc nhỏ của việc đang làm; dấu + là đã xong */
    checklist: string[];
  }) {
    const t = TEMPLATES.find((x) => x.id === o.template)!;
    const stages = t.stages.map((s, i) => ({ id: `${o.id}-s${i}`, name: s.name }));
    projects.push({
      id: o.id,
      code: `DA-${year}-00${projects.length + 1}`,
      name: o.name,
      client: clients.find((c) => c.id === o.client)!.name,
      category: t.category,
      description: "",
      status: "active",
      managerId: o.manager,
      creatorId: GD,
      startDate: day(o.start),
      dueDate: day(o.due),
      stages,
      payments: o.payments.map(([label, amount, due, paid], i): Payment => ({
        id: `${o.id}-p${i}`,
        label,
        amount,
        dueDate: day(due),
        paidAt: paid ? day(due) : undefined,
      })),
      budget: o.budget,
      costs: o.costs.map(([label, kind, amount, n], i) => ({ id: `${o.id}-c${i}`, label, kind, amount, date: day(n) })),
      ...past(o.start),
    });
    const current = o.checklist.map((x, i) => ({ id: `${o.id}-n${i}`, title: x.replace("+", ""), done: x.startsWith("+") }));
    const steps = t.stages.flatMap((s, i) => s.tasks.map((x) => ({ ...x, stageId: stages[i].id })));
    // Việc chưa làm chia hạn theo tỉ lệ số ngày của mẫu, giống khi tạo dự án thật
    const ahead = steps.slice(o.done + 1).reduce((n, x) => n + x.days, 0);
    let sum = 0;
    steps.forEach((s, i) => {
      const finished = i < o.done;
      if (i > o.done) sum += s.days;
      const due = finished
        ? Math.round(o.start + ((-2 - o.start) * (i + 1)) / o.done)
        : Math.round(o.next + ((o.due - o.next) * sum) / Math.max(1, ahead));
      tasks.push({
        id: `${o.id}-t${i}`,
        title: s.title,
        description: stepNote(s),
        category: t.category,
        priority: i === o.done ? "high" : "normal",
        status: finished ? "done" : i === o.done ? "doing" : "todo",
        progress: finished ? 100 : i === o.done ? checklistProgress(current) : 0,
        assigneeId: i % 4 === 3 ? GD : o.manager,
        creatorId: GD,
        startDate: i === o.done ? day(o.next - 12) : undefined,
        dueDate: day(due),
        checklist: i === o.done ? current : s.sub?.map((title, k) => ({ id: `${o.id}-t${i}-${k}`, title, done: finished })),
        completedAt: finished ? at(due + (i === 3 ? 2 : 0), "16:00") : undefined,
        comments: [],
        projectId: o.id,
        stageId: s.stageId,
        order: i + 1,
        ...past(o.start),
      });
    });
  }

  project({ id: "da1", template: "gpmt", name: "Giấy phép môi trường nhà máy bao bì", client: "kh1", start: -62, due: 52, done: 7, manager: PGD, next: 0,
    payments: [["Tạm ứng", 96_000_000, -42, true], ["Nộp hồ sơ", 64_000_000, -5, false], ["Nhận giấy phép", 80_000_000, 54, false]],
    budget: 150_000_000,
    costs: [["Lấy mẫu, phân tích hiện trạng", "phan_tich", 46_000_000, -38], ["Thuê tư vấn phản biện", "thue_ngoai", 32_000_000, -20], ["Đi lại, in ấn hồ sơ", "di_lai", 9_500_000, -9]],
    checklist: ["+In và đóng quyển hồ sơ", "+Nộp phí thẩm định", "Nộp hồ sơ trực tuyến", "Nhận phiếu tiếp nhận"] });
  project({ id: "da2", template: "htxl", name: "Hệ thống xử lý nước thải 50 m³/ngày", client: "kh2", start: -58, due: 110, done: 5, manager: PGD, next: -3,
    payments: [["Tạm ứng", 420_000_000, -45, true], ["Giao thiết bị", 560_000_000, 12, false], ["Nghiệm thu", 350_000_000, 111, false]],
    budget: 980_000_000,
    costs: [["Khảo sát, thiết kế", "nhan_cong", 65_000_000, -40], ["Vật liệu xây dựng bể", "vat_tu", 185_000_000, -18], ["Đặt cọc máy thổi khí, bơm", "vat_tu", 120_000_000, -4]],
    checklist: ["+Chốt danh mục vật tư", "+Lấy 3 báo giá nhà cung cấp", "+Đặt cọc máy thổi khí, bơm", "Đặt tủ điện điều khiển", "Nhận hàng tại công trình"] });
  project({ id: "da3", template: "quan-trac", name: "Quan trắc môi trường định kỳ", client: "kh3", start: -20, due: 18, done: 4, manager: PGD, next: 2,
    payments: [["Tạm ứng", 20_000_000, -15, true], ["Nộp báo cáo", 28_000_000, 22, false]],
    budget: 30_000_000,
    costs: [["Phân tích mẫu nước thải, khí thải", "phan_tich", 18_500_000, -6], ["Xe đi lấy mẫu", "di_lai", 2_400_000, -12]],
    checklist: ["+Nhập kết quả phân tích", "+Đối chiếu quy chuẩn nước thải", "Đối chiếu quy chuẩn khí thải"] });

  /** Dự án đã xong trong 14 tháng qua, để báo cáo có số liệu so sánh. Đợt thanh toán: tên, số tiền, ngày hạn, trả chậm mấy ngày */
  const finished: { deal: Omit<Deal, "code" | "note" | "creatorId" | "createdAt" | "updatedAt">; n: number }[] = [];
  function done(id: string, name: string, client: string, category: string, start: number, end: number,
    payments: [string, number, number, number][], budget: number, costs: [string, CostKind, number, number][]) {
    const n = projects.length + 1;
    projects.push({
      id, code: `DA-${year}-00${n}`, name, client: clients.find((c) => c.id === client)!.name, category, description: "",
      status: "done", managerId: PGD, creatorId: GD, startDate: day(start), dueDate: day(end), stages: [{ id: `${id}-s0`, name: "Bàn giao" }],
      payments: payments.map(([label, amount, due, wait], i) => ({ id: `${id}-p${i}`, label, amount, dueDate: day(due), paidAt: day(due + wait) })),
      budget, costs: costs.map(([label, kind, amount, d], i) => ({ id: `${id}-c${i}`, label, kind, amount, date: day(d) })),
      createdAt: at(start), updatedAt: at(end), completedAt: at(end),
    });
    tasks.push({
      id: `${id}-t0`, title: "Bàn giao, thanh lý hợp đồng", description: "", category, priority: "normal", status: "done", progress: 100, assigneeId: PGD, creatorId: GD,
      dueDate: day(end), completedAt: at(end, "15:00"), comments: [], projectId: id, stageId: `${id}-s0`, order: 1, createdAt: at(start), updatedAt: at(end),
    });
    finished.push({ n: n + 5, deal: { id: `hd-${id}`, clientId: client, title: name, category, stage: "signed", value: payments.reduce((t, x) => t + x[1], 0), projectId: id, steps: ["yeu-cau", "khao-sat", "soan", "tam-ung"], quoteDate: day(start - 14), signedAt: day(start), endDate: day(end) } });
  }
  done("da4", "Cải tạo trạm xử lý nước thải dệt nhuộm", "kh3", "Thiết kế & thi công", -420, -225,
    [["Tạm ứng", 210_000_000, -415, 2], ["Giao thiết bị", 280_000_000, -325, 9], ["Nghiệm thu", 160_000_000, -222, 14]], 470_000_000,
    [["Thiết kế, bản vẽ", "nhan_cong", 48_000_000, -400], ["Bơm, máy thổi khí", "vat_tu", 176_000_000, -345], ["Thi công lắp đặt", "thue_ngoai", 118_000_000, -290], ["Vật tư đường ống", "vat_tu", 74_000_000, -262], ["Chạy thử, lấy mẫu", "phan_tich", 26_000_000, -232]]);
  done("da5", "Giấy phép môi trường nhà máy thực phẩm", "kh2", "Hồ sơ pháp lý môi trường", -300, -130,
    [["Tạm ứng", 78_000_000, -295, 0], ["Nộp hồ sơ", 65_000_000, -205, 6], ["Nhận giấy phép", 52_000_000, -128, 4]], 112_000_000,
    [["Lấy mẫu hiện trạng", "phan_tich", 38_000_000, -270], ["Tư vấn phản biện", "thue_ngoai", 30_000_000, -198], ["Phí hồ sơ, đi lại", "di_lai", 11_500_000, -160]]);
  done("da6", "Hệ thống xử lý bụi xưởng bao bì", "kh1", "Thiết kế & thi công", -190, -78,
    [["Tạm ứng", 150_000_000, -186, 1], ["Giao thiết bị", 170_000_000, -120, 5], ["Nghiệm thu", 95_000_000, -80, 3]], 305_000_000,
    [["Quạt hút, lọc bụi", "vat_tu", 142_000_000, -158], ["Thi công lắp đặt", "thue_ngoai", 81_000_000, -108], ["Nhân công giám sát", "nhan_cong", 32_000_000, -92]]);
  done("da7", "Quan trắc môi trường năm trước", "kh1", "Quan trắc môi trường", -385, -95,
    [["Kỳ 1", 14_000_000, -355, 3], ["Kỳ 2", 14_000_000, -265, 0], ["Kỳ 3", 14_000_000, -175, 7], ["Kỳ 4", 14_000_000, -97, 2]], 36_000_000,
    [["Phân tích mẫu kỳ 1", "phan_tich", 8_000_000, -365], ["Phân tích mẫu kỳ 2", "phan_tich", 8_200_000, -275], ["Phân tích mẫu kỳ 3", "phan_tich", 8_100_000, -185], ["Phân tích mẫu kỳ 4", "phan_tich", 8_400_000, -105]]);

  const single = (id: string, title: string, a: UserId, due: number | null, extra: Partial<Task> = {}): Task => ({
    id, title, description: "", category: "Hành chính & kế toán", priority: "normal", status: "todo", progress: 0,
    assigneeId: a, creatorId: a === GD ? PGD : GD, dueDate: due === null ? undefined : day(due), comments: [], ...past(-6), ...extra,
  });
  tasks.push(
    single("v1", "Rà soát chi phí hoá chất tháng này", GD, 0, { status: "doing", progress: 40 }),
    single("v2", "Gọi lại khách sạn Mẫu D về báo giá", PGD, 1, { category: "Báo giá & hợp đồng", priority: "high" }),
    single("v3", "Gia hạn hợp đồng thuê thiết bị đo", GD, -2, { priority: "urgent" }),
    single("v4", "Cập nhật hồ sơ năng lực công ty", PGD, null),
    ...[0, -8, -9, -16, -23, -30, -31, -37, -44, -45].map((n, i) =>
      single(`x${i}`, `Báo cáo công việc tuần ${10 - i}`, i % 2 ? GD : PGD, n, { status: "done", progress: 100, completedAt: at(n, "08:00") }),
    ),
  );

  const deal = (d: Partial<Deal> & Pick<Deal, "id" | "clientId" | "title" | "category" | "stage">, n: number): Deal => ({
    code: `HD-${year}-${String(n).padStart(3, "0")}`, note: "", creatorId: PGD, ...past(-10 * n), ...d,
    value: d.items ? itemsValue(d.items, d.stage) : d.value,
  });
  const item = (id: string, name: string, templateId: string | undefined, [qty, unit]: [number, string], price: number, status: DealItem["status"], projectId?: string): DealItem => ({
    id, name, templateId, qty, unit, price, status, projectId,
  });
  const ALL_STEPS = ["yeu-cau", "khao-sat", "soan", "tam-ung"];
  const deals: Deal[] = [
    deal({ id: "hd1", clientId: "kh1", title: "Hồ sơ giấy phép môi trường", category: "Hồ sơ pháp lý môi trường", stage: "signed", quoteDate: day(-75), signedAt: day(-63), endDate: day(54), steps: ALL_STEPS, items: [
      item("hm11", "Hồ sơ giấy phép môi trường nhà máy bao bì", "gpmt", [1, "bộ"], 240_000_000, "accepted", "da1"),
      item("hm12", "Quan trắc môi trường năm đầu", "quan-trac", [4, "kỳ"], 12_000_000, "accepted"),
      item("hm13", "Cải tạo kho chất thải nguy hại", "htxl", [1, "gói"], 95_000_000, "declined"),
    ] }, 1),
    deal({ id: "hd2", clientId: "kh2", title: "Thiết kế, thi công hệ thống nước thải 50 m³/ngày", category: "Thiết kế & thi công", stage: "signed", quoteDate: day(-80), signedAt: day(-61), endDate: day(111), steps: ALL_STEPS, items: [item("hm21", "Hệ thống xử lý nước thải 50 m³/ngày", "htxl", [1, "hệ"], 1_330_000_000, "accepted", "da2")] }, 2),
    deal({ id: "hd3", clientId: "kh3", title: "Quan trắc môi trường định kỳ", category: "Quan trắc môi trường", stage: "signed", quoteDate: day(-30), signedAt: day(-21), endDate: day(22), steps: ALL_STEPS, items: [item("hm31", "Quan trắc môi trường định kỳ", "quan-trac", [1, "kỳ"], 48_000_000, "accepted", "da3")] }, 3),
    deal({ id: "hd4", clientId: "kh4", title: "Đăng ký môi trường cho khách sạn", category: "Hồ sơ pháp lý môi trường", stage: "sent", quoteDate: day(-7), steps: ["yeu-cau"], items: [item("hm41", "Đăng ký môi trường", "dkmt", [1, "bộ"], 35_000_000, "pending")] }, 4),
    deal({ id: "hd5", clientId: "kh5", title: "Gói xử lý khí thải hàn và hồ sơ môi trường", category: "Thiết kế & thi công", stage: "sent", quoteDate: day(-3), approvalId: "tk3", steps: ["yeu-cau", "khao-sat"], items: [
      item("hm51", "Hệ thống xử lý khí thải hàn", "htxl", [1, "hệ"], 320_000_000, "accepted"),
      item("hm52", "Đăng ký môi trường", "dkmt", [1, "bộ"], 35_000_000, "accepted"),
      item("hm53", "Quan trắc khí thải", "quan-trac", [2, "kỳ"], 12_500_000, "pending"),
      item("hm54", "Vận hành thuê sau bàn giao", undefined, [4, "tháng"], 10_000_000, "pending"),
      item("hm55", "Bảo trì trọn gói năm đầu", undefined, [1, "năm"], 60_000_000, "declined"),
    ] }, 5),
    deal({ id: "hd6", clientId: "kh3", title: "Cung cấp hoá chất xử lý nước thải", category: "Vận hành & bàn giao", stage: "draft", approvalId: "tk1", steps: ["yeu-cau"], items: [
      item("hm61", "Hoá chất keo tụ PAC", undefined, [4000, "kg"], 14_000, "pending"),
      item("hm62", "Polymer", undefined, [300, "kg"], 100_000, "pending"),
    ] }, 6),
    deal({ id: "hd7", clientId: "kh1", title: "Vận hành hệ thống nước thải trọn gói năm", category: "Vận hành & bàn giao", stage: "draft", steps: ["yeu-cau"], items: [item("hm71", "Vận hành hệ thống nước thải", undefined, [12, "tháng"], 15_000_000, "pending")] }, 7),
    deal({ id: "hd8", clientId: "kh2", title: "Cải tạo hệ thống thoát nước mưa", category: "Thiết kế & thi công", stage: "lost", quoteDate: day(-40), items: [item("hm81", "Cải tạo hệ thống thoát nước mưa", "htxl", [1, "gói"], 150_000_000, "declined")], note: "Khách chọn làm sau." }, 8),
    ...finished.map((x) => ({ ...deal(x.deal, x.n), createdAt: x.deal.quoteDate + "T02:00:00.000Z", updatedAt: x.deal.signedAt + "T02:00:00.000Z" })),
  ];

  const approval = (a: Partial<Approval> & Pick<Approval, "id" | "type" | "title" | "submitterId">, n: number, ago: number): Approval => ({
    code: `TK-${year}-00${n}`, description: "", approverId: a.submitterId === GD ? PGD : GD, status: "pending",
    history: [{ at: at(ago), by: a.submitterId, action: "submit" }], ...past(ago), ...a,
  });
  const approvals: Approval[] = [
    approval({ id: "tk1", type: "bao_gia", title: "Báo giá hoá chất xử lý nước thải", submitterId: PGD, partner: clients[2].name, amount: 86_000_000, dueDate: day(1), description: "Giá tính cho 3 tháng, đã gồm vận chuyển." }, 1, -1),
    approval({ id: "tk2", type: "thanh_toan", title: "Thanh toán nhà cung cấp bơm định lượng", submitterId: GD, amount: 38_500_000, dueDate: day(2), description: "Theo hoá đơn mẫu, giao đủ hàng." }, 2, -1),
    approval({ id: "tk3", type: "bao_gia", title: "Báo giá hệ thống xử lý khí thải hàn", submitterId: PGD, partner: clients[4].name, amount: 420_000_000, status: "approved", decidedAt: at(-3), decisionNote: "Đồng ý, gửi khách trong hôm nay.",
      history: [{ at: at(-4), by: PGD, action: "submit" }, { at: at(-3), by: GD, action: "approve", note: "Đồng ý, gửi khách trong hôm nay." }] }, 3, -4),
    approval({ id: "tk4", type: "mua_sam", title: "Mua máy đo pH cầm tay", submitterId: PGD, amount: 12_000_000, status: "revise", decisionNote: "Bổ sung thêm một báo giá để so sánh.",
      history: [{ at: at(-3), by: PGD, action: "submit" }, { at: at(-2), by: GD, action: "revise", note: "Bổ sung thêm một báo giá để so sánh." }] }, 4, -3),
  ];

  const event = (e: Partial<CalEvent> & Pick<CalEvent, "id" | "title" | "type">, n: number): CalEvent => ({
    date: day(n), participants: [GD, PGD], createdBy: GD, ...past(-3), ...e,
  });
  const events: CalEvent[] = [
    event({ id: "l1", title: "Họp giao ban", type: "hop", start: "08:30", end: "09:30" }, 0),
    event({ id: "l2", title: "Khảo sát nhà máy Mẫu B", type: "hien_truong", start: "14:00", end: "16:00", location: clients[1].address }, 0),
    event({ id: "l3", title: "Gặp khách sạn Mẫu D", type: "khach_hang", start: "10:00", end: "11:00" }, 2),
    event({ id: "l4", title: "Nộp báo cáo quan trắc", type: "han_nop" }, 6),
    event({ id: "l5", title: "Nghiệm thu phần xây dựng", type: "nghiem_thu", start: "09:00", end: "11:30" }, 11),
  ];

  const doc = (d: Partial<OfficeDoc> & Pick<OfficeDoc, "id" | "type" | "title">, n: number): OfficeDoc => ({
    date: day(n), note: "", creatorId: PGD, ...past(n), ...d,
  });
  const documents: OfficeDoc[] = [
    doc({ id: "tl1", type: "giay_phep", title: "Giấy phép môi trường nhà máy dệt nhuộm", number: "01/GPMT-VD", party: "Cơ quan cấp phép (ví dụ)", clientId: "kh3", expiresAt: day(24) }, -1070),
    doc({ id: "tl2", type: "giay_phep", title: "Giấy chứng nhận đủ điều kiện quan trắc", number: "02/CN-VD", party: "Cơ quan cấp phép (ví dụ)", expiresAt: day(-4), note: "Đang làm thủ tục gia hạn." }, -1099),
    doc({ id: "tl3", type: "giay_phep", title: "Giấy phép môi trường nhà máy thực phẩm", number: "03/GPMT-VD", party: "Cơ quan cấp phép (ví dụ)", clientId: "kh2", projectId: "da2", expiresAt: day(820) }, -270),
    doc({ id: "tl4", type: "den", title: "Yêu cầu bổ sung hồ sơ giấy phép môi trường", number: "15/VD-MT", party: "Cơ quan thẩm định (ví dụ)", clientId: "kh1", projectId: "da1" }, -6),
    doc({ id: "tl5", type: "di", title: "Văn bản giải trình, bổ sung hồ sơ", number: "08/CV-EG", party: "Cơ quan thẩm định (ví dụ)", clientId: "kh1", projectId: "da1" }, -2),
    doc({ id: "tl6", type: "ho_so", title: "Bản vẽ thiết kế hệ thống nước thải", party: clients[1].name, clientId: "kh2", projectId: "da2" }, -25),
    doc({ id: "tl7", type: "di", title: "Thư mời họp nghiệm thu", number: "09/CV-EG", party: clients[1].name, clientId: "kh2", projectId: "da2" }, -1),
  ];

  const calcs: Calc[] = [
    { id: "bt1", kind: "be", name: "Bể xử lý nước thải 50 m³/ngày", projectId: "da2", data: { ...calcDefaults("be"), Q: "50", BOD: "600", COD: "1100", TSS: "350", TKN: "60" }, creatorId: PGD, ...past(-30) },
    { id: "bt2", kind: "hoa_chat", name: "Hoá chất vận hành trạm 50 m³/ngày", projectId: "da2", data: { ...calcDefaults("hoa_chat"), Q: "50", c0_gia: "10.000", c1_gia: "80.000", c2_gia: "15.000", c3_gia: "40.000" }, creatorId: PGD, ...past(-12) },
    {
      id: "bt3", kind: "bang_tinh", name: "Khối lượng lắp đặt (ví dụ)", projectId: "da2",
      data: quoteSheet([["Đào đất hố bể", "m³", "120", "90.000"], ["Bê tông thành bể", "m³", "38,5", "2.400.000"], ["Lắp đặt đường ống", "m", "85", "180.000"], ["Lắp đặt thiết bị", "bộ", "6", "3.500.000"]], 6),
      creatorId: GD, ...past(-5),
    },
  ];

  const posts: Post[] = [
    { id: "b1", authorId: GD, title: "Kế hoạch tuần này", content: "- Hoàn tất hồ sơ bổ sung cho nhà máy bao bì\n- Chốt báo giá hoá chất\n- Khảo sát lắp đặt tại nhà máy Mẫu B", pinned: true, ...past(-2) },
  ];
  const messages: Message[] = [
    { id: "m1", fromId: PGD, toId: GD, text: "Hồ sơ bổ sung của nhà máy bao bì đã gửi hôm qua.", createdAt: at(-1, "16:10") },
    { id: "m2", fromId: GD, toId: PGD, text: "Tốt rồi, chiều nay mình đi khảo sát nhà máy Mẫu B nhé.", createdAt: at(-1, "16:25") },
  ];
  const log = (id: string, actorId: UserId, text: string, link: string, n: number, hm: string): Activity => ({ id, actorId, text, link, createdAt: at(n, hm) });
  const activity: Activity[] = [
    log("a1", PGD, 'Phó Giám đốc trình Giám đốc duyệt báo giá "Báo giá hoá chất xử lý nước thải"', "/trinh-ky?mo=tk1", -1, "15:40"),
    log("a2", GD, 'Giám đốc trình Phó Giám đốc duyệt đề nghị thanh toán "Thanh toán nhà cung cấp bơm định lượng"', "/trinh-ky?mo=tk2", -1, "14:20"),
    log("a3", PGD, 'Phó Giám đốc lưu công văn đi "Thư mời họp nghiệm thu"', "/tai-lieu?mo=tl7", -1, "10:05"),
    log("a4", GD, 'Giám đốc duyệt "Báo giá hệ thống xử lý khí thải hàn"', "/trinh-ky?mo=tk3", -3, "11:15"),
  ];

  return {
    data: { clients, deals, documents, calcs, projects, tasks, approvals, events, posts, messages, activity },
    counters: {
      client: clients.length,
      [`deal:${year}`]: deals.length,
      [`project:${year}`]: projects.length,
      [`approval:${year}`]: approvals.length,
    },
  };
}

/** Tăng số phiên bản khi đổi dữ liệu mẫu, để bản demo đang chạy nạp lại ngay */
const stamp = (today: string) => `${today}.7`;

export async function resetDemoData(): Promise<void> {
  if (!isDemo()) throw new Error("Chỉ đặt lại dữ liệu trên bản demo.");
  const store = kv();
  const today = todayISO();
  const { data, counters } = build(today);
  await Promise.all(DATA_KEYS.map((k) => store.del(`vpa:${k}`)));
  await Promise.all((["giamdoc", "phogiamdoc"] as const).map(resetDemoChats));
  await Promise.all([
    ...Object.entries(data).flatMap(([col, list]) => list.map((x) => store.hset(`vpa:${col}`, x.id, JSON.stringify(x)))),
    ...Object.entries(counters).map(([k, n]) => store.set(`vpa:counter:${k}`, String(n))),
    store.set("vpa:seeded", new Date().toISOString()),
    store.set("vpa:demo-day", stamp(today)),
  ]);
}

/** Tạo dữ liệu mẫu ở lần mở đầu tiên trong ngày, để ngày tháng luôn hợp lý */
export async function ensureDemoData(): Promise<void> {
  if ((await kv().get("vpa:demo-day")) !== stamp(todayISO())) await resetDemoData();
}
