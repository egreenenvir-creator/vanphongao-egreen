import type { NextRequest } from "next/server";
import { fail, readBody, text, withUser } from "@/lib/api";
import { aiProvider, buildContext, streamReply } from "@/lib/ai";
import { getDoc, setDoc } from "@/lib/db";
import type { AiMessage } from "@/lib/types";

export const maxDuration = 120;

const KEEP = 60; // số tin nhắn lưu lại cho mỗi người
const SEND = 20; // số tin nhắn gần nhất gửi kèm cho mô hình

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const oidc = req.headers.get("x-vercel-oidc-token");
    const provider = aiProvider(oidc);
    if (!provider) {
      return fail(
        "Trợ lý AI chưa được kết nối. Thêm ANTHROPIC_API_KEY (hoặc bật Vercel AI Gateway) theo hướng dẫn trong README.",
        503,
      );
    }
    const b = await readBody(req);
    const question = text(b.message, 8000);
    if (!question) return fail("Nhập câu hỏi cho trợ lý.");

    const key = `ai:${user.id}`;
    const history = (await getDoc<AiMessage[]>(key)) ?? [];
    const userMsg: AiMessage = { role: "user", content: question, at: new Date().toISOString() };
    const convo = [...history, userMsg];
    const context = await buildContext();
    const gen = streamReply(
      provider,
      user,
      context,
      convo.slice(-SEND).map(({ role, content }) => ({ role, content })),
      oidc,
    );

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let answer = "";
        try {
          for await (const piece of gen) {
            answer += piece;
            controller.enqueue(encoder.encode(piece));
          }
        } catch (e) {
          console.error(e);
          const msg = `\n\n_(Trợ lý gặp lỗi: ${e instanceof Error ? e.message : "không rõ"})_`;
          answer += msg;
          controller.enqueue(encoder.encode(msg));
        } finally {
          if (answer.trim()) {
            const done: AiMessage = { role: "assistant", content: answer, at: new Date().toISOString() };
            await setDoc(key, [...convo, done].slice(-KEEP));
          }
          controller.close();
        }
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
