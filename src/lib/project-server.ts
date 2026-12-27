import "server-only";
import { oneOf, optText, safeLink, text } from "./api";
import { getOne, listAll, newId } from "./db";
import { isISODate, todayISO } from "./time";
import { COST_KINDS, type Cost, type Payment, type Project, type Stage, type SubTask, type Task } from "./types";
import { parseAmount } from "./validate";

type Placement = Pick<Task, "projectId" | "stageId" | "order">;

/** Kiểm tra dự án/giai đoạn gửi lên; bỏ trống dự án nghĩa là việc không thuộc dự án nào */
export async function resolvePlacement(projectId: unknown, stageId: unknown): Promise<Placement | { error: string }> {
  const pid = text(projectId, 100);
  if (!pid) return { projectId: undefined, stageId: undefined, order: undefined };
  const project = await getOne<Project>("projects", pid);
  if (!project) return { error: "Dự án này không còn tồn tại." };
  const stage = project.stages.find((s) => s.id === stageId) ?? project.stages[0];
  const siblings = (await listAll<Task>("tasks")).filter((t) => t.projectId === pid);
  const order = siblings.reduce((n, t) => Math.max(n, t.order ?? 0), 0) + 1;
  return { projectId: pid, stageId: stage.id, order };
}

const rows = (v: unknown, max: number): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === "object").slice(0, max) : [];

export function parseStages(v: unknown, current: Stage[] = []): Stage[] {
  const known = new Set(current.map((s) => s.id));
  const out: Stage[] = [];
  for (const r of rows(v, 20)) {
    const name = text(r.name, 100);
    if (!name) continue;
    const id = typeof r.id === "string" && known.delete(r.id) ? r.id : newId();
    out.push({ id, name });
  }
  return out;
}

export function parsePayments(v: unknown, current: Payment[] = []): Payment[] {
  const known = new Set(current.map((p) => p.id));
  return rows(v, 30).map((r, i) => ({
    id: typeof r.id === "string" && known.delete(r.id) ? r.id : newId(),
    label: optText(r.label, 100) ?? `Đợt ${i + 1}`,
    amount: parseAmount(r.amount),
    dueDate: isISODate(r.dueDate) ? r.dueDate : undefined,
    paidAt: isISODate(r.paidAt) ? r.paidAt : undefined,
  }));
}

/** Trả về chuỗi khi có lỗi cần báo cho người dùng */
export function parseCosts(v: unknown, current: Cost[] = []): Cost[] | string {
  const known = new Set(current.map((c) => c.id));
  const out: Cost[] = [];
  for (const r of rows(v, 500)) {
    const label = text(r.label, 200);
    const amount = parseAmount(r.amount);
    if (!label) return "Nhập nội dung khoản chi.";
    if (!amount) return "Nhập số tiền của khoản chi.";
    if (text(r.link) && !safeLink(r.link)) return "Đường dẫn chứng từ phải bắt đầu bằng https://";
    out.push({
      id: typeof r.id === "string" && known.delete(r.id) ? r.id : newId(),
      label,
      kind: oneOf(r.kind, COST_KINDS) ? r.kind : "khac",
      amount,
      date: isISODate(r.date) ? r.date : todayISO(),
      link: safeLink(r.link),
    });
  }
  return out;
}

export function parseChecklist(v: unknown, current: SubTask[] = []): SubTask[] {
  const known = new Set(current.map((c) => c.id));
  const out: SubTask[] = [];
  for (const r of rows(v, 50)) {
    const title = text(r.title, 200);
    if (!title) continue;
    out.push({ id: typeof r.id === "string" && known.delete(r.id) ? r.id : newId(), title, done: r.done === true });
  }
  return out;
}
