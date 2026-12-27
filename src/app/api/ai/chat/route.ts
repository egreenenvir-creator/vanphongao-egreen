import { after, type NextRequest } from "next/server";
import { fail, readBody, text, withUser } from "@/lib/api";
import { aiProvider, buildContext, streamReply } from "@/lib/ai";
import { addAnswer, addQuestion, validChatId } from "@/lib/chats";
import type { AiMessage } from "@/lib/types";

export const maxDuration = 120;

const SEND = 20; // số tin nhắn gần nhất gửi kèm cho mô hình

/** Phần hội thoại gửi cho mô hình: bỏ câu trả lời rỗng và luôn bắt đầu bằng câu hỏi */
function forModel(list: AiMessage[]) {
  const recent = list.filter((m) => m.content.trim()).slice(-SEND);
  return recent.slice(recent.findIndex((m) => m.role === "user")).map(({ role, content }) => ({ role, content }));
}

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const provider = aiProvider();
    if (!provider) return fail("Trợ lý chưa có khoá Claude API. Dùng nút “Trợ lý AI” ở đầu trang để hỏi bằng tài khoản của bạn.", 503);
    const b = await readBody(req);
    const question = text(b.message, 8000);
    if (!question) return fail("Nhập câu hỏi cho trợ lý.");
    if (!validChatId(b.chatId)) return fail("Không rõ cuộc trò chuyện.");
    const chatId = b.chatId;
    const from = Number.isInteger(b.from) && (b.from as number) >= 0 ? (b.from as number) : undefined;

    const [list, context] = await Promise.all([addQuestion(user.id, chatId, question, from), buildContext()]);
    const askedAt = list[list.length - 1].at;

    const stop = new AbortController();
    req.signal.addEventListener("abort", () => stop.abort());
    const encoder = new TextEncoder();
    let finished = () => {};
    // Giữ máy chủ chạy tới khi lưu xong, kể cả khi người dùng bấm dừng
    after(new Promise<void>((r) => (finished = r)));

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let answer = "";
        let error: string | undefined;
        try {
          for await (const piece of streamReply(provider, user, context, forModel(list), stop.signal)) {
            if (stop.signal.aborted) break;
            answer += piece;
            controller.enqueue(encoder.encode(piece));
          }
        } catch (e) {
          error = e instanceof Error ? e.message : "Trợ lý chưa trả lời được.";
        }
        try {
          const stopped = stop.signal.aborted || undefined;
          if (answer.trim() || error)
            await addAnswer(user.id, chatId, { role: "assistant", content: answer, at: new Date().toISOString(), error, stopped }, askedAt);
          if (!stopped) controller.close();
        } catch (e) {
          console.error(e);
          if (!stop.signal.aborted) controller.error(e);
        } finally {
          finished();
        }
      },
      cancel() {
        stop.abort();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
      },
    });
  });
}
