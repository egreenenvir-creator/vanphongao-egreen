import { TEMPLATES } from "./projects";
import type { Approval, Deal, DealItem, DealItemStatus, Project } from "./types";

/* ---------------- Quy trình báo giá, hợp đồng ----------------
   Đi trước các quy trình chuyên môn: khách chốt từng hạng mục, ký hợp đồng,
   rồi mỗi hạng mục đã chốt mở thành một dự án theo quy trình của nó. */

export const ITEM_STATUS: Record<DealItemStatus, string> = {
  pending: "Chờ trả lời",
  accepted: "Khách chốt",
  declined: "Không làm",
};

export const itemAmount = (x: Pick<DealItem, "qty" | "price">): number => Math.round(x.qty * x.price);

const sum = (list: DealItem[]) => list.reduce((n, x) => n + itemAmount(x), 0);

export const acceptedTotal = (d: Deal): number => sum((d.items ?? []).filter((x) => x.status === "accepted"));

/** Giá trị báo giá: đang chào thì bỏ hạng mục khách không làm, đã ký thì chỉ tính hạng mục đã chốt */
export function itemsValue(items: DealItem[], stage: Deal["stage"]): number {
  if (stage === "signed") return sum(items.filter((x) => x.status === "accepted"));
  if (stage === "lost") return sum(items);
  return sum(items.filter((x) => x.status !== "declined"));
}

/** Các dự án thực hiện hợp đồng này */
export function dealProjectIds(d: Deal): string[] {
  return [d.projectId, ...(d.items ?? []).map((x) => x.projectId)].filter((x): x is string => !!x);
}

/** Phần giá trị hợp đồng thuộc về một dự án */
export function dealValueFor(d: Deal, projectId: string): number {
  const own = (d.items ?? []).filter((x) => x.projectId === projectId && x.status === "accepted");
  if (own.length) return sum(own);
  return d.projectId === projectId ? (d.value ?? 0) : 0;
}

export const templateName = (id?: string): string | undefined => TEMPLATES.find((t) => t.id === id)?.name;

/** Lý do chưa ký được; không có nghĩa là ký được */
export function signBlock(d: Deal): string | null {
  if (!d.items?.length) return null;
  const waiting = d.items.filter((x) => x.status === "pending").length;
  if (waiting) return `Còn ${waiting} hạng mục khách chưa trả lời.`;
  if (!d.items.some((x) => x.status === "accepted")) return "Khách chưa chốt hạng mục nào.";
  return null;
}

export interface QuoteStep {
  id: string;
  title: string;
  /** Bước đánh dấu tay; các bước còn lại app tự biết */
  manual?: boolean;
}

export const QUOTE_STEPS: QuoteStep[] = [
  { id: "yeu-cau", title: "Ghi nhận yêu cầu của khách", manual: true },
  { id: "khao-sat", title: "Khảo sát, lấy số liệu báo giá", manual: true },
  { id: "lap", title: "Lập báo giá theo hạng mục" },
  { id: "duyet", title: "Duyệt nội bộ" },
  { id: "gui", title: "Gửi báo giá cho khách" },
  { id: "chot", title: "Khách chốt từng hạng mục" },
  { id: "soan", title: "Soạn hợp đồng theo hạng mục đã chốt", manual: true },
  { id: "ky", title: "Ký hợp đồng" },
  { id: "tam-ung", title: "Nhận tạm ứng", manual: true },
  { id: "du-an", title: "Mở dự án chuyên môn" },
];

/** Giá hiện tại cao hơn mức đã duyệt thì phải trình lại */
export const overApproved = (d: Deal, a?: Approval): boolean =>
  !!a && a.status === "approved" && a.amount !== undefined && (d.value ?? 0) > a.amount;

export function quoteProgress(d: Deal, approval: Approval | undefined, projects: Project[]) {
  const signed = d.stage === "signed";
  const items = d.items ?? [];
  const has = (id?: string) => !!id && projects.some((p) => p.id === id);
  const auto: Record<string, boolean> = {
    lap: items.length > 0 || !!d.value,
    duyet: approval?.status === "approved" && !overApproved(d, approval),
    gui: d.stage === "sent" || signed,
    chot: signed || (d.stage === "sent" && items.length > 0 && !signBlock(d)),
    ky: signed,
    "du-an": signed && (items.length ? items.filter((x) => x.status === "accepted").every((x) => has(x.projectId)) : has(d.projectId)),
  };
  const steps = QUOTE_STEPS.map((s) => ({ ...s, done: s.manual ? !!d.steps?.includes(s.id) : auto[s.id] }));
  // Bước bị bỏ qua trước một bước đã xong thì không nhắc lại nữa
  const last = steps.findLastIndex((s) => s.done);
  const next = d.stage === "lost" ? undefined : (steps.find((s, i) => !s.done && i > last) ?? steps.find((s) => !s.done));
  return { steps, next, done: steps.filter((s) => s.done).length };
}
