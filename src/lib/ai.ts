import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { ITEM_STATUS, itemAmount } from "./deals";
import { clientMoney } from "./clients";
import { listAll } from "./db";
import { costTotal, projectStats } from "./projects";
import { addDays, fmtDate, fmtMoney, longDate, nowHM, todayISO } from "./time";
import {
  APPROVAL_STATUS,
  APPROVAL_TYPES,
  EVENT_TYPES,
  PEOPLE,
  PRIORITY,
  PROJECT_STATUS,
  TASK_STATUS,
  otherOf,
  type AiMessage,
  DEAL_STAGE,
  DOC_REMIND_DAYS,
  DOC_TYPES,
  type Approval,
  type CalEvent,
  type Client,
  type Deal,
  type OfficeDoc,
  type Person,
  type Post,
  type Project,
  type Task,
} from "./types";

/**
 * Trợ lý AI gọi thẳng Claude API của Anthropic khi có ANTHROPIC_API_KEY.
 * Chưa có khoá thì trang Trợ lý AI soạn sẵn nội dung để người dùng tự hỏi trên claude.ai.
 * AI_PROVIDER=mock dùng để thử giao diện, trả lời mẫu không tốn phí.
 */
export type Provider = "anthropic" | "mock";

export function aiProvider(): Provider | null {
  if (process.env.AI_PROVIDER === "mock") return "mock";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  return null;
}

export function aiLabel(): string | null {
  const p = aiProvider();
  if (!p) return null;
  return p === "mock" ? "Chế độ chạy thử, câu trả lời mẫu" : `Claude API (${model()})`;
}

function model(): string {
  return process.env.AI_MODEL?.replace(/^anthropic\//, "") || "claude-sonnet-5-5";
}

/* ---------------- Ngữ cảnh văn phòng gửi kèm cho AI ---------------- */

export interface ContextSection {
  key: string;
  label: string;
  text: string;
}

/** Dữ liệu văn phòng chia theo mục, để người dùng chọn được mục nào gửi kèm */
export async function buildSections(): Promise<ContextSection[]> {
  const today = todayISO();
  const [tasks, approvals, events, posts, projects, clients, deals, documents] = await Promise.all([
    listAll<Task>("tasks"),
    listAll<Approval>("approvals"),
    listAll<CalEvent>("events"),
    listAll<Post>("posts"),
    listAll<Project>("projects"),
    listAll<Client>("clients"),
    listAll<Deal>("deals"),
    listAll<OfficeDoc>("documents"),
  ]);

  const out: ContextSection[] = [];
  let lines: string[] = [];
  /** Gom các dòng vừa viết thành một mục */
  const close = (key: string, label: string) => {
    if (lines.length) out.push({ key, label, text: lines.join("\n") });
    lines = [];
  };

  const running = projects
    .filter((p) => p.status !== "done")
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  lines.push(`## Dự án chưa hoàn thành (${running.length})`);
  for (const p of running.slice(0, 20)) {
    const st = projectStats(p, tasks, today);
    const unpaid = p.payments.filter((x) => !x.paidAt);
    lines.push(
      `- ${p.code} [${PROJECT_STATUS[p.status]}, ${st.progress}%] ${p.name}${p.client ? ` | khách hàng: ${p.client}` : ""} | quản lý: ${PEOPLE[p.managerId].title} | lĩnh vực: ${p.category}${p.dueDate ? ` | hạn: ${fmtDate(p.dueDate)}` : ""} | giai đoạn: ${st.stages.map((s) => `${s.name} ${s.progress}%`).join("; ")}${st.next ? ` | bước tiếp theo: ${st.next.title}` : ""}${st.overdue ? ` | ${st.overdue} việc quá hạn` : ""}${p.costs?.length ? ` | đã chi: ${fmtMoney(costTotal(p))}${p.budget ? ` trên dự toán ${fmtMoney(p.budget)}` : ""}` : ""}${unpaid.length ? ` | chưa thu: ${unpaid.map((x) => `${x.label}${x.amount ? ` ${fmtMoney(x.amount)}` : ""}${x.dueDate ? ` (hạn ${fmtDate(x.dueDate)})` : ""}`).join("; ")}` : ""}`,
    );
  }

  close("projects", "Dự án");

  if (clients.length) {
    lines.push(`## Khách hàng (${clients.length})`);
    for (const c of clients.slice(0, 40)) {
      const m = clientMoney(c, deals, projects);
      lines.push(`- ${c.code} ${c.name}${m.signed ? ` | hợp đồng đã ký: ${fmtMoney(m.signed)} | còn phải thu: ${fmtMoney(m.owed)}` : ""}`);
    }
  }
  const openDeals = deals.filter((d) => d.stage === "draft" || d.stage === "sent");
  if (openDeals.length) {
    lines.push(`## Báo giá đang mở (${openDeals.length})`);
    for (const d of openDeals.slice(0, 20)) {
      lines.push(
        `- ${d.code} [${DEAL_STAGE[d.stage]}] ${d.title} | khách hàng: ${clients.find((c) => c.id === d.clientId)?.name ?? "không rõ"}${d.value ? ` | giá trị: ${fmtMoney(d.value)}` : ""}${d.stage === "sent" && d.quoteDate ? ` | gửi ngày: ${fmtDate(d.quoteDate)}` : ""}`,
      );
      for (const x of (d.items ?? []).slice(0, 15)) lines.push(`  - ${x.name}: ${fmtMoney(itemAmount(x))}, ${ITEM_STATUS[x.status].toLowerCase()}`);
    }
  }
  close("clients", "Khách hàng & báo giá");

  const expiring = documents.filter((d) => d.expiresAt && d.expiresAt <= addDays(today, DOC_REMIND_DAYS));
  if (expiring.length) {
    lines.push(`## Giấy tờ hết hạn hoặc sắp hết hạn (${expiring.length})`);
    for (const d of expiring) lines.push(`- ${DOC_TYPES[d.type]}: ${d.title} | hết hạn: ${fmtDate(d.expiresAt)}`);
  }

  close("documents", "Giấy tờ sắp hết hạn");

  const open = tasks
    .filter((t) => t.status !== "done")
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  lines.push(`## Công việc chưa xong (${open.length})`);
  for (const t of open.slice(0, 40)) {
    lines.push(
      `- [${TASK_STATUS[t.status]}, ${t.progress}%] ${t.title} | phụ trách: ${PEOPLE[t.assigneeId].title} | giao bởi: ${PEOPLE[t.creatorId].title} | ưu tiên: ${PRIORITY[t.priority]} | lĩnh vực: ${t.category}${t.dueDate ? ` | hạn: ${fmtDate(t.dueDate)}` : ""}${t.description ? ` | mô tả: ${t.description.slice(0, 200)}` : ""}`,
    );
  }
  const doneRecent = tasks
    .filter((t) => t.status === "done" && t.completedAt && t.completedAt.slice(0, 10) >= addDays(today, -7))
    .slice(0, 10);
  if (doneRecent.length) {
    lines.push(`## Việc hoàn thành trong 7 ngày qua`);
    for (const t of doneRecent) lines.push(`- ${t.title} (${PEOPLE[t.assigneeId].title})`);
  }

  close("tasks", "Công việc");

  const activeApprovals = approvals
    .filter((a) => a.status === "pending" || a.status === "revise")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  lines.push(`## Hồ sơ trình duyệt đang mở (${activeApprovals.length})`);
  for (const a of activeApprovals.slice(0, 30)) {
    lines.push(
      `- ${a.code} [${APPROVAL_STATUS[a.status]}] ${APPROVAL_TYPES[a.type]}: ${a.title}${a.partner ? ` | đối tác: ${a.partner}` : ""}${a.amount ? ` | số tiền: ${fmtMoney(a.amount)}` : ""} | người trình: ${PEOPLE[a.submitterId].title} | người duyệt: ${PEOPLE[a.approverId].title} | ngày trình: ${fmtDate(a.createdAt.slice(0, 10))}${a.dueDate ? ` | cần duyệt trước: ${fmtDate(a.dueDate)}` : ""}${a.description ? ` | nội dung: ${a.description.slice(0, 300)}` : ""}`,
    );
  }

  close("approvals", "Trình duyệt");

  const upcoming = events
    .filter((e) => e.date >= today && e.date <= addDays(today, 14))
    .sort((a, b) => (a.date + (a.start ?? "")).localeCompare(b.date + (b.start ?? "")));
  lines.push(`## Lịch 14 ngày tới (${upcoming.length})`);
  for (const e of upcoming) {
    lines.push(
      `- ${longDate(e.date)}${e.start ? ` ${e.start}${e.end ? `–${e.end}` : ""}` : ""} | ${EVENT_TYPES[e.type]}: ${e.title}${e.location ? ` | tại: ${e.location}` : ""} | tham gia: ${e.participants.map((p) => PEOPLE[p].title).join(", ")}`,
    );
  }

  close("events", "Lịch");

  const recentPosts = posts.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  if (recentPosts.length) {
    lines.push(`## Bảng tin gần đây`);
    for (const p of recentPosts) lines.push(`- ${p.title}: ${p.content.slice(0, 200).replace(/\n/g, " ")}`);
  }

  close("posts", "Bảng tin");
  return out;
}

export async function buildContext(): Promise<string> {
  return (await buildSections()).map((x) => x.text).join("\n");
}

/** Phần chỉ dẫn cố định, chưa có dữ liệu và giờ giấc */
export function instructions(user: Person): string {
  const other = PEOPLE[otherOf(user.id)];
  return `Bạn là Trợ lý AI riêng của ${user.name} – ${user.title} Công ty Egreen, trong "Văn phòng số Egreen".
Ban giám đốc gồm 2 người: ${PEOPLE.giamdoc.name} (Giám đốc) và ${PEOPLE.phogiamdoc.name} (Phó Giám đốc). Người đang trò chuyện với bạn là ${user.title}; người còn lại là ${other.name} (${other.title}).

Về công ty: Egreen hoạt động trong lĩnh vực môi trường, quy mô dưới 10 người, gồm Ban giám đốc, phòng Hành chính tổng hợp (báo giá dịch vụ, kế toán, tư vấn pháp lý môi trường) và phòng Công nghệ (tính toán, thiết kế, giám sát thi công, vận hành, bàn giao). Dịch vụ chính: hồ sơ pháp lý môi trường (giấy phép môi trường, đăng ký môi trường, báo cáo công tác bảo vệ môi trường, quan trắc), thiết kế và thi công hệ thống xử lý nước thải, khí thải; cung cấp hoá chất xử lý.

Việc bạn làm:
- Tóm tắt tình hình công việc, nhắc việc quá hạn và sắp đến hạn, sắp xếp thứ tự ưu tiên.
- Soạn thảo: công văn, tờ trình, quyết định, thông báo nội bộ, email, tin nhắn Zalo, nội dung giao việc. Văn bản hành chính trình bày theo thể thức Nghị định 30/2020/NĐ-CP khi phù hợp.
- Phân tích hồ sơ trình duyệt và gợi ý ý kiến phê duyệt, nêu điểm cần kiểm tra thêm.
- Trả lời câu hỏi chuyên môn môi trường ở mức tham khảo; với quy định pháp luật, nêu tên văn bản và khuyên kiểm tra lại bản hiện hành.

Nguyên tắc:
- Luôn trả lời bằng tiếng Việt, xưng "em", gọi người dùng là "${user.salutation}". Ngắn gọn, đi thẳng vào việc; dùng gạch đầu dòng khi liệt kê.
- Chỉ dựa vào dữ liệu văn phòng bên dưới khi nói về công việc, hồ sơ, lịch. Không bịa số liệu, tên khách hàng hay ngày tháng; thiếu thông tin thì nói rõ và hỏi lại.
- Bạn không tự tạo, sửa hay duyệt hồ sơ trong hệ thống; khi cần, hướng dẫn người dùng thao tác ở mục tương ứng (Dự án & hồ sơ, Khách hàng & hợp đồng, Quản lý văn bản, Giao việc, Trình duyệt, Công cụ tính toán, Lịch, Trao đổi).`;
}

export function nowLine(): string {
  return `Hôm nay là ${longDate(todayISO())}, bây giờ khoảng ${nowHM()} (giờ Việt Nam).`;
}

/* ---------------- Gọi mô hình và trả về luồng chữ ---------------- */

type Msg = Pick<AiMessage, "role" | "content">;

/** Lỗi đã có lời giải thích cho người dùng */
export class AiError extends Error {}

function explain(e: unknown): AiError {
  if (e instanceof AiError) return e;
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
    return new AiError("Khoá Claude API không đúng hoặc đã bị thu hồi. Kiểm tra lại ANTHROPIC_API_KEY trên Vercel.");
  if (e instanceof Anthropic.RateLimitError) return new AiError("Claude đang nhận quá nhiều câu hỏi. Đợi một phút rồi thử lại.");
  if (e instanceof Anthropic.NotFoundError) return new AiError("Không tìm thấy mô hình AI đã đặt. Kiểm tra lại AI_MODEL trên Vercel.");
  if (e instanceof Anthropic.APIConnectionError) return new AiError("Không kết nối được tới Claude. Thử lại sau ít phút.");
  if (e instanceof Anthropic.APIError) {
    if (e.type === "billing_error" || /credit balance/i.test(e.message))
      return new AiError("Tài khoản Claude API đã hết tín dụng.");
    if ((e.status ?? 0) >= 500) return new AiError("Claude đang quá tải. Thử lại sau ít phút.");
  }
  return new AiError("Claude chưa trả lời được. Thử lại sau ít phút.");
}

async function* streamAnthropic(user: Person, context: string, messages: Msg[], signal: AbortSignal): AsyncGenerator<string> {
  const client = new Anthropic();
  const m = model();
  // Khi bộ lọc an toàn từ chối nhầm, máy chủ của Anthropic tự chuyển sang mô hình khác. Haiku không có phần này.
  const fallback = /haiku/.test(m) ? {} : { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const };
  const stream = client.beta.messages.stream(
    {
      model: m,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
      // Chỉ dẫn và dữ liệu giống nhau giữa các câu hỏi liền nhau nên được lưu đệm; giờ giấc để riêng phía sau
      system: [
        {
          type: "text",
          text: `${instructions(user)}\n\n# Dữ liệu văn phòng hiện tại\n${context || "(chưa có dữ liệu)"}`,
          cache_control: { type: "ephemeral" },
        },
        { type: "text", text: nowLine() },
      ],
      messages,
      ...fallback,
    },
    { signal },
  );
  for await (const ev of stream) {
    if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield ev.delta.text;
    if (ev.type === "message_delta") {
      if (ev.delta.stop_reason === "refusal") throw new AiError("Claude từ chối trả lời câu này. Thử diễn đạt lại câu hỏi.");
      if (ev.delta.stop_reason === "max_tokens") throw new AiError("Câu trả lời quá dài nên bị cắt. Nhắn “viết tiếp” để xem phần còn lại.");
    }
  }
}

async function* streamMock(user: Person, messages: Msg[], signal: AbortSignal): AsyncGenerator<string> {
  const last = messages[messages.length - 1]?.content ?? "";
  const reply =
    `Dạ ${user.salutation}, đây là câu trả lời mẫu ở **chế độ chạy thử**, chưa kết nối Claude.\n\n` +
    `- Câu hỏi: ${last.slice(0, 120)}\n- Số tin nhắn gửi kèm: ${messages.length}\n\n` +
    `| Cột | Ví dụ |\n| --- | --- |\n| Việc | Báo cáo tuần |\n| Hạn | Thứ Sáu |\n\n` +
    `Khi có ANTHROPIC_API_KEY, em sẽ trả lời thật dựa trên dữ liệu văn phòng.`;
  for (const chunk of reply.match(/[\s\S]{1,8}/g) ?? []) {
    if (signal.aborted) return;
    await new Promise((r) => setTimeout(r, 25));
    yield chunk;
  }
}

export async function* streamReply(
  provider: Provider,
  user: Person,
  context: string,
  messages: Msg[],
  signal: AbortSignal,
): AsyncGenerator<string> {
  try {
    yield* provider === "anthropic" ? streamAnthropic(user, context, messages, signal) : streamMock(user, messages, signal);
  } catch (e) {
    if (signal.aborted) return;
    console.error(e);
    throw explain(e);
  }
}
