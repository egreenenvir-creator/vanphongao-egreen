import type { CalcData, CalcKind } from "./calc";

// Kiểu dữ liệu dùng chung cho cả máy chủ và giao diện

export type UserId = "giamdoc" | "phogiamdoc";

export interface Person {
  id: UserId;
  name: string;
  title: string;
  short: string;
  initials: string;
  /** Cách xưng hô trong lời chào, ví dụ "chị Sương" */
  salutation: string;
  color: string;
}

export const PEOPLE: Record<UserId, Person> = {
  giamdoc: {
    id: "giamdoc",
    name: "Lê Thị Hồng Sương",
    title: "Giám đốc",
    short: "GĐ",
    initials: "HS",
    salutation: "chị Sương",
    color: "#9A5B13",
  },
  phogiamdoc: {
    id: "phogiamdoc",
    name: "Nguyễn Tuấn Anh",
    title: "Phó Giám đốc",
    short: "PGĐ",
    initials: "TA",
    salutation: "anh Tuấn Anh",
    color: "#1F6F8B",
  },
};

export const USER_IDS: UserId[] = ["giamdoc", "phogiamdoc"];

export function isUserId(v: unknown): v is UserId {
  return v === "giamdoc" || v === "phogiamdoc";
}

export function otherOf(id: UserId): UserId {
  return id === "giamdoc" ? "phogiamdoc" : "giamdoc";
}

/* ---------------- Công việc ---------------- */

export type TaskStatus = "todo" | "doing" | "review" | "done";
export type Priority = "low" | "normal" | "high" | "urgent";

export const TASK_STATUS: Record<TaskStatus, string> = {
  todo: "Cần làm",
  doing: "Đang làm",
  review: "Chờ nghiệm thu",
  done: "Hoàn thành",
};
export const TASK_STATUS_ORDER: TaskStatus[] = ["todo", "doing", "review", "done"];

export const PRIORITY: Record<Priority, string> = {
  low: "Thấp",
  normal: "Bình thường",
  high: "Cao",
  urgent: "Khẩn",
};
export const PRIORITY_ORDER: Priority[] = ["urgent", "high", "normal", "low"];

export const TASK_CATEGORIES = [
  "Hồ sơ pháp lý môi trường",
  "Quan trắc môi trường",
  "Báo giá & hợp đồng",
  "Thiết kế & thi công",
  "Vận hành & bàn giao",
  "Hành chính & kế toán",
  "Khác",
] as const;

export interface Comment {
  id: string;
  authorId: UserId;
  text: string;
  createdAt: string;
}

/** Việc nhỏ trong một công việc; có việc nhỏ thì tiến độ tự tính theo số mục đã xong */
export interface SubTask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: Priority;
  status: TaskStatus;
  progress: number;
  assigneeId: UserId;
  creatorId: UserId;
  startDate?: string;
  dueDate?: string;
  checklist?: SubTask[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  comments: Comment[];
  /** Dự án và giai đoạn chứa việc này (nếu có) */
  projectId?: string;
  stageId?: string;
  /** Thứ tự bước trong dự án */
  order?: number;
}

/* ---------------- Dự án & hồ sơ ---------------- */

export type ProjectStatus = "active" | "paused" | "done";

export const PROJECT_STATUS: Record<ProjectStatus, string> = {
  active: "Đang làm",
  paused: "Tạm dừng",
  done: "Hoàn thành",
};

export interface Stage {
  id: string;
  name: string;
}

/** Một đợt thanh toán theo hợp đồng */
export interface Payment {
  id: string;
  label: string;
  amount?: number;
  dueDate?: string;
  /** Ngày khách đã trả */
  paidAt?: string;
}

export type CostKind = "vat_tu" | "nhan_cong" | "thue_ngoai" | "phan_tich" | "di_lai" | "khac";

export const COST_KINDS: Record<CostKind, string> = {
  vat_tu: "Vật tư, thiết bị",
  nhan_cong: "Nhân công",
  thue_ngoai: "Thuê ngoài",
  phan_tich: "Lấy mẫu, phân tích",
  di_lai: "Đi lại, công tác",
  khac: "Khác",
};

/** Một khoản chi của dự án */
export interface Cost {
  id: string;
  label: string;
  kind: CostKind;
  amount: number;
  date: string;
  /** Đường dẫn hoá đơn, chứng từ */
  link?: string;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  client: string;
  category: string;
  description: string;
  status: ProjectStatus;
  managerId: UserId;
  creatorId: UserId;
  startDate?: string;
  dueDate?: string;
  /** Thư mục hồ sơ trên Google Drive/OneDrive */
  link?: string;
  stages: Stage[];
  payments: Payment[];
  /** Dự toán chi phí và các khoản đã chi */
  budget?: number;
  costs?: Cost[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

/* ---------------- Khách hàng & hợp đồng ---------------- */

export type ClientStatus = "lead" | "active" | "paused";

export const CLIENT_STATUS: Record<ClientStatus, string> = {
  lead: "Đang chào",
  active: "Đang làm",
  paused: "Tạm ngưng",
};

export interface Contact {
  id: string;
  name: string;
  role?: string;
  phone?: string;
  email?: string;
}

export interface Client {
  id: string;
  code: string;
  name: string;
  taxCode?: string;
  address?: string;
  industry?: string;
  status: ClientStatus;
  contacts: Contact[];
  note: string;
  creatorId: UserId;
  createdAt: string;
  updatedAt: string;
}

export type DealStage = "draft" | "sent" | "signed" | "lost";

export const DEAL_STAGE: Record<DealStage, string> = {
  draft: "Đang soạn",
  sent: "Đã gửi báo giá",
  signed: "Đã ký hợp đồng",
  lost: "Không thành",
};
export const DEAL_STAGE_ORDER: DealStage[] = ["draft", "sent", "signed", "lost"];

export type DealItemStatus = "pending" | "accepted" | "declined";

/** Một hạng mục trong báo giá; khách chốt hoặc bỏ từng hạng mục */
export interface DealItem {
  id: string;
  name: string;
  /** Quy trình chuyên môn sẽ dùng khi mở dự án */
  templateId?: string;
  unit?: string;
  qty: number;
  price: number;
  status: DealItemStatus;
  projectId?: string;
}

/** Một báo giá, khi khách đồng ý thì chuyển thành hợp đồng */
export interface Deal {
  id: string;
  code: string;
  clientId: string;
  title: string;
  category: string;
  stage: DealStage;
  /** Có hạng mục thì app tự cộng từ hạng mục */
  value?: number;
  items?: DealItem[];
  /** Các bước đánh dấu tay đã xong, xem QUOTE_STEPS */
  steps?: string[];
  quoteDate?: string;
  signedAt?: string;
  endDate?: string;
  link?: string;
  note: string;
  /** Dự án thực hiện hợp đồng và hồ sơ trình duyệt, nếu đã tạo */
  projectId?: string;
  approvalId?: string;
  creatorId: UserId;
  createdAt: string;
  updatedAt: string;
}

/* ---------------- Quản lý văn bản ---------------- */

export type DocType = "den" | "di" | "giay_phep" | "ho_so" | "khac";

export const DOC_TYPES: Record<DocType, string> = {
  den: "Công văn đến",
  di: "Công văn đi",
  giay_phep: "Giấy phép",
  ho_so: "Hồ sơ bàn giao",
  khac: "Khác",
};

export interface OfficeDoc {
  id: string;
  type: DocType;
  title: string;
  /** Số, ký hiệu trên văn bản */
  number?: string;
  date?: string;
  /** Cơ quan gửi, nơi nhận hoặc nơi cấp */
  party?: string;
  clientId?: string;
  projectId?: string;
  expiresAt?: string;
  link?: string;
  note: string;
  creatorId: UserId;
  createdAt: string;
  updatedAt: string;
}

/** Nhắc trước khi giấy tờ hết hạn chừng này ngày */
export const DOC_REMIND_DAYS = 60;

/* ---------------- Trình duyệt ---------------- */

export type ApprovalType =
  | "bao_gia"
  | "hop_dong"
  | "thanh_toan"
  | "mua_sam"
  | "cong_van"
  | "khac";

export const APPROVAL_TYPES: Record<ApprovalType, string> = {
  bao_gia: "Báo giá",
  hop_dong: "Hợp đồng",
  thanh_toan: "Đề nghị thanh toán",
  mua_sam: "Đề xuất mua sắm",
  cong_van: "Công văn",
  khac: "Khác",
};

export type ApprovalStatus = "pending" | "approved" | "rejected" | "revise";

export const APPROVAL_STATUS: Record<ApprovalStatus, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  revise: "Cần bổ sung",
};

export type ApprovalAction =
  | "submit"
  | "approve"
  | "reject"
  | "revise"
  | "resubmit"
  | "comment";

export const APPROVAL_ACTION_TEXT: Record<ApprovalAction, string> = {
  submit: "Trình duyệt",
  approve: "Đã duyệt",
  reject: "Từ chối",
  revise: "Yêu cầu bổ sung",
  resubmit: "Trình lại",
  comment: "Ghi chú",
};

export interface ApprovalHistory {
  at: string;
  by: UserId;
  action: ApprovalAction;
  note?: string;
}

export interface Approval {
  id: string;
  code: string;
  type: ApprovalType;
  title: string;
  description: string;
  amount?: number;
  partner?: string;
  link?: string;
  submitterId: UserId;
  approverId: UserId;
  status: ApprovalStatus;
  dueDate?: string;
  decisionNote?: string;
  decidedAt?: string;
  createdAt: string;
  updatedAt: string;
  history: ApprovalHistory[];
}

/* ---------------- Lịch ---------------- */

export type EventType =
  | "hop"
  | "khach_hang"
  | "hien_truong"
  | "han_nop"
  | "nghiem_thu"
  | "khac";

export const EVENT_TYPES: Record<EventType, string> = {
  hop: "Họp",
  khach_hang: "Gặp khách hàng",
  hien_truong: "Khảo sát hiện trường",
  han_nop: "Hạn nộp hồ sơ",
  nghiem_thu: "Nghiệm thu, bàn giao",
  khac: "Khác",
};

export const EVENT_COLORS: Record<EventType, string> = {
  hop: "#14746F",
  khach_hang: "#1F6F8B",
  hien_truong: "#5B7F2B",
  han_nop: "#B5432A",
  nghiem_thu: "#9A5B13",
  khac: "#5E6B67",
};

export interface CalEvent {
  id: string;
  title: string;
  type: EventType;
  date: string;
  start?: string;
  end?: string;
  location?: string;
  participants: UserId[];
  note?: string;
  createdBy: UserId;
  createdAt: string;
  updatedAt: string;
}

/* ---------------- Trao đổi ---------------- */

export interface Message {
  id: string;
  fromId: UserId;
  toId: UserId;
  text: string;
  createdAt: string;
}

export interface Post {
  id: string;
  authorId: UserId;
  title: string;
  content: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

/* ---------------- Hoạt động & AI ---------------- */

export interface Activity {
  id: string;
  actorId: UserId;
  text: string;
  link: string;
  createdAt: string;
}

export interface AiMessage {
  role: "user" | "assistant";
  content: string;
  at: string;
  /** Lý do câu trả lời bị lỗi hoặc dở dang */
  error?: string;
  /** Người dùng bấm dừng giữa chừng */
  stopped?: boolean;
  /** Câu trả lời lấy từ claude.ai rồi dán vào */
  pasted?: boolean;
}

/** Một cuộc trò chuyện với trợ lý, chỉ chủ nhân xem được */
export interface AiChat {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReadState {
  messagesAt?: string;
  activityAt?: string;
}

/* ---------------- Phản hồi API ---------------- */

export type StorageMode = "redis" | "file" | "tmp";

export interface MeResponse {
  user: Person;
  other: Person;
  flags: {
    defaultPassword: boolean;
    storage: StorageMode;
    ai: string | null;
    /** Bản demo với dữ liệu mẫu */
    demo: boolean;
  };
}

export interface SummaryResponse {
  today: string;
  myOpenTasks: Task[];
  overdueCount: number;
  pendingForMe: Approval[];
  needRevision: Approval[];
  mySubmittedPending: number;
  todayEvents: CalEvent[];
  upcoming: UpcomingItem[];
  activity: Activity[];
  unreadActivity: number;
  unreadMessages: number;
  projects: ProjectCard[];
  /** Dự án cần chú ý nhất, nếu có */
  focus?: ProjectCard;
  overview: Overview;
}

/** Số liệu toàn công ty cho biểu đồ trên trang Tổng quan */
export interface Overview {
  openTasks: number;
  due: { late: number; soon: number; later: number; none: number };
  weeks: { label: string; range: string; count: number }[];
  money: { total: number; paid: number; rows: { key: string; label: string; amount: number; late: boolean }[] };
}

export type Schedule = "late" | "ontrack" | "early" | "waiting";

export const SCHEDULE: Record<Schedule, string> = {
  late: "Chậm lịch",
  ontrack: "Đúng lịch",
  early: "Sớm lịch",
  waiting: "Chưa tới ngày bắt đầu",
};

/** Dự án đang làm, rút gọn cho trang Tổng quan */
export interface ProjectCard {
  id: string;
  code: string;
  name: string;
  client: string;
  progress: number;
  expected?: number;
  overdue: number;
  nextTask?: string;
  schedule?: Schedule;
  dueDate?: string;
  /** Lý do cần chú ý, việc nặng nhất đứng trước */
  reasons: string[];
}

export interface UpcomingItem {
  kind: "task" | "event" | "approval" | "project" | "payment" | "document";
  id: string;
  title: string;
  date: string;
  start?: string;
  type?: EventType;
  ownerId?: UserId;
  link: string;
}

/* ---------------- Công cụ tính toán ---------------- */

/** Một bản tính đã lưu; data giữ đúng chữ người dùng gõ, kết quả luôn tính lại khi mở */
export interface Calc {
  id: string;
  kind: CalcKind;
  name: string;
  projectId?: string;
  data: CalcData;
  creatorId: UserId;
  createdAt: string;
  updatedAt: string;
}

/** Một tài khoản Claude được phép đọc dữ liệu văn phòng */
export interface ClaudeConnection {
  id: string;
  createdAt: string;
  usedAt: string;
}
