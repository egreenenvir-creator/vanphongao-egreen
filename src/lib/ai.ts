import "server-only";
import { ITEM_STATUS, itemAmount } from "./deals";
import { clientMoney } from "./clients";
import { listAll } from "./db";
import { demoReply } from "./demo-ai";
import { isDemo } from "./demo-mode";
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
 * Trợ lý AI dùng một trong hai nguồn (ưu tiên theo thứ tự):
 * 1. ANTHROPIC_API_KEY                         -> gọi thẳng Claude API của Anthropic
 * 2. AI_GATEWAY_API_KEY hoặc chạy trên Vercel  -> gọi qua Vercel AI Gateway
 * AI_PROVIDER=mock dùng cho chạy thử, trả lời mẫu không tốn phí.
 */
export type Provider = "anthropic" | "gateway" | "mock";

/** oidcHint: token OIDC Vercel gửi kèm trong yêu cầu (header x-vercel-oidc-token), nếu có */
export function aiProvider(oidcHint?: string | null): Provider | null {
  if (isDemo() || process.env.AI_PROVIDER === "mock") return "mock";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || oidcHint) return "gateway";
  // Chạy trên Vercel nhưng chưa thấy token: vẫn thử AI Gateway, token đến theo từng yêu cầu
  if (process.env.VERCEL) return "gateway";
  return null;
}

export function aiLabel(): string | null {
  const p = aiProvider();
  if (!p) return null;
  if (p === "mock") return isDemo() ? "Bản demo, câu trả lời mẫu." : "Chế độ chạy thử";
  return `${p === "anthropic" ? "Anthropic" : "Vercel AI Gateway"} (${model(p)})`;
}

function model(p: Provider): string {
  if (process.env.AI_MODEL) return process.env.AI_MODEL;
  return p === "gateway" ? "anthropic/claude-sonnet-5.5" : "claude-sonnet-5-5";
}

/* ---------------- Ngữ cảnh văn phòng gửi kèm cho AI ---------------- */

export async function buildContext(): Promise<string> {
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

  const lines: string[] = [];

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
  const expiring = documents.filter((d) => d.expiresAt && d.expiresAt <= addDays(today, DOC_REMIND_DAYS));
  if (expiring.length) {
    lines.push(`## Giấy tờ hết hạn hoặc sắp hết hạn (${expiring.length})`);
    for (const d of expiring) lines.push(`- ${DOC_TYPES[d.type]}: ${d.title} | hết hạn: ${fmtDate(d.expiresAt)}`);
  }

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

  const activeApprovals = approvals
    .filter((a) => a.status === "pending" || a.status === "revise")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  lines.push(`## Hồ sơ trình ký đang mở (${activeApprovals.length})`);
  for (const a of activeApprovals.slice(0, 30)) {
    lines.push(
      `- ${a.code} [${APPROVAL_STATUS[a.status]}] ${APPROVAL_TYPES[a.type]}: ${a.title}${a.partner ? ` | đối tác: ${a.partner}` : ""}${a.amount ? ` | số tiền: ${fmtMoney(a.amount)}` : ""} | người trình: ${PEOPLE[a.submitterId].title} | người duyệt: ${PEOPLE[a.approverId].title} | ngày trình: ${fmtDate(a.createdAt.slice(0, 10))}${a.dueDate ? ` | cần duyệt trước: ${fmtDate(a.dueDate)}` : ""}${a.description ? ` | nội dung: ${a.description.slice(0, 300)}` : ""}`,
    );
  }

  const upcoming = events
    .filter((e) => e.date >= today && e.date <= addDays(today, 14))
    .sort((a, b) => (a.date + (a.start ?? "")).localeCompare(b.date + (b.start ?? "")));
  lines.push(`## Lịch 14 ngày tới (${upcoming.length})`);
  for (const e of upcoming) {
    lines.push(
      `- ${longDate(e.date)}${e.start ? ` ${e.start}${e.end ? `–${e.end}` : ""}` : ""} | ${EVENT_TYPES[e.type]}: ${e.title}${e.location ? ` | tại: ${e.location}` : ""} | tham gia: ${e.participants.map((p) => PEOPLE[p].title).join(", ")}`,
    );
  }

  const recentPosts = posts.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  if (recentPosts.length) {
    lines.push(`## Bảng tin gần đây`);
    for (const p of recentPosts) lines.push(`- ${p.title}: ${p.content.slice(0, 200).replace(/\n/g, " ")}`);
  }

  return lines.join("\n");
}

export function systemPrompt(user: Person, context: string): string {
  const other = PEOPLE[otherOf(user.id)];
  const today = todayISO();
  return `Bạn là Trợ lý AI riêng của ${user.name} – ${user.title} Công ty Egreen, trong "Văn phòng số Egreen".
Ban giám đốc gồm 2 người: ${PEOPLE.giamdoc.name} (Giám đốc) và ${PEOPLE.phogiamdoc.name} (Phó Giám đốc). Người đang trò chuyện với bạn là ${user.title}; người còn lại là ${other.name} (${other.title}).

Về công ty: Egreen hoạt động trong lĩnh vực môi trường, quy mô dưới 10 người, gồm Ban giám đốc, phòng Hành chính tổng hợp (báo giá dịch vụ, kế toán, tư vấn pháp lý môi trường) và phòng Công nghệ (tính toán, thiết kế, giám sát thi công, vận hành, bàn giao). Dịch vụ chính: hồ sơ pháp lý môi trường (giấy phép môi trường, đăng ký môi trường, báo cáo công tác bảo vệ môi trường, quan trắc), thiết kế và thi công hệ thống xử lý nước thải, khí thải; cung cấp hoá chất xử lý.

Hôm nay là ${longDate(today)}, bây giờ khoảng ${nowHM()} (giờ Việt Nam).

Việc bạn làm:
- Tóm tắt tình hình công việc, nhắc việc quá hạn và sắp đến hạn, sắp xếp thứ tự ưu tiên.
- Soạn thảo: công văn, tờ trình, quyết định, thông báo nội bộ, email, tin nhắn Zalo, nội dung giao việc. Văn bản hành chính trình bày theo thể thức Nghị định 30/2020/NĐ-CP khi phù hợp.
- Phân tích hồ sơ trình ký và gợi ý ý kiến phê duyệt, nêu điểm cần kiểm tra thêm.
- Trả lời câu hỏi chuyên môn môi trường ở mức tham khảo; với quy định pháp luật, nêu tên văn bản và khuyên kiểm tra lại bản hiện hành.

Nguyên tắc:
- Luôn trả lời bằng tiếng Việt, xưng "em", gọi người dùng là "${user.salutation}". Ngắn gọn, đi thẳng vào việc; dùng gạch đầu dòng khi liệt kê.
- Chỉ dựa vào dữ liệu văn phòng bên dưới khi nói về công việc, hồ sơ, lịch. Không bịa số liệu, tên khách hàng hay ngày tháng; thiếu thông tin thì nói rõ và hỏi lại.
- Bạn không tự tạo, sửa hay duyệt hồ sơ trong hệ thống; khi cần, hướng dẫn người dùng thao tác ở mục tương ứng (Dự án & hồ sơ, Khách hàng & hợp đồng, Tài liệu & văn bản, Giao việc, Trình ký, Công cụ tính toán, Lịch, Trao đổi).

# Dữ liệu văn phòng hiện tại
${context || "(chưa có dữ liệu)"}`;
}

/* ---------------- Gọi mô hình và trả về luồng chữ ---------------- */

type Msg = Pick<AiMessage, "role" | "content">;

async function* parseSSE(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (line.startsWith("data:")) yield line.slice(5).trim();
    }
  }
}

async function* streamAnthropic(system: string, messages: Msg[]): AsyncGenerator<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({ model: model("anthropic"), max_tokens: 4096, system, messages, stream: true }),
  });
  if (!res.ok || !res.body) {
    const t = await res.text().catch(() => "");
    throw new Error(`Anthropic API trả lỗi ${res.status}: ${t.slice(0, 300)}`);
  }
  for await (const data of parseSSE(res.body)) {
    try {
      const ev = JSON.parse(data);
      if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") yield ev.delta.text as string;
      if (ev.type === "error") throw new Error(ev.error?.message ?? "Lỗi từ Anthropic API");
    } catch (e) {
      if (e instanceof SyntaxError) continue;
      throw e;
    }
  }
}

async function* streamGateway(system: string, messages: Msg[], oidc?: string | null): AsyncGenerator<string> {
  const key = process.env.AI_GATEWAY_API_KEY || oidc || process.env.VERCEL_OIDC_TOKEN;
  if (!key) throw new Error("Chưa có quyền dùng AI Gateway. Bật AI Gateway cho dự án hoặc đặt AI_GATEWAY_API_KEY.");
  const res = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: model("gateway"),
      max_tokens: 4096,
      stream: true,
      messages: [{ role: "system", content: system }, ...messages],
    }),
  });
  if (!res.ok || !res.body) {
    const t = await res.text().catch(() => "");
    if (t.includes("customer_verification_required")) {
      throw new Error("tài khoản Vercel cần thêm thẻ thanh toán để dùng AI. Vào Vercel, mục AI Gateway để thêm thẻ rồi hỏi lại");
    }
    throw new Error(`AI Gateway trả lỗi ${res.status}: ${t.slice(0, 300)}`);
  }
  for await (const data of parseSSE(res.body)) {
    if (data === "[DONE]") break;
    try {
      const ev = JSON.parse(data);
      const piece = ev.choices?.[0]?.delta?.content;
      if (typeof piece === "string") yield piece;
    } catch {
      /* dòng không phải JSON */
    }
  }
}

async function* streamMock(user: Person, messages: Msg[], context: string): AsyncGenerator<string> {
  const last = messages[messages.length - 1]?.content ?? "";
  if (isDemo()) {
    for (const chunk of demoReply(user, last, context).match(/[\s\S]{1,14}/g) ?? []) {
      await new Promise((r) => setTimeout(r, 12));
      yield chunk;
    }
    return;
  }
  const taskCount = (context.match(/^## Công việc chưa xong \((\d+)\)/m) ?? [])[1] ?? "0";
  const apprCount = (context.match(/^## Hồ sơ trình ký đang mở \((\d+)\)/m) ?? [])[1] ?? "0";
  const reply =
    `Dạ ${user.salutation}, đây là câu trả lời mẫu ở **chế độ chạy thử** (chưa kết nối Claude).\n\n` +
    `- Câu hỏi: _${last.slice(0, 120)}_\n- Văn phòng đang có **${taskCount}** việc chưa xong và **${apprCount}** hồ sơ trình ký đang mở.\n\n` +
    `Khi gắn khoá ANTHROPIC_API_KEY hoặc AI Gateway, em sẽ trả lời thật dựa trên dữ liệu này.`;
  for (const chunk of reply.match(/[\s\S]{1,12}/g) ?? []) {
    await new Promise((r) => setTimeout(r, 15));
    yield chunk;
  }
}

export function streamReply(
  provider: Provider,
  user: Person,
  context: string,
  messages: Msg[],
  oidc?: string | null,
): AsyncGenerator<string> {
  const system = systemPrompt(user, context);
  if (provider === "anthropic") return streamAnthropic(system, messages);
  if (provider === "gateway") return streamGateway(system, messages, oidc);
  return streamMock(user, messages, context);
}
