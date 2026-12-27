import type { NextRequest } from "next/server";
import { fail, ok, readBody, text, withUser } from "@/lib/api";
import { addAnswer, addQuestion, deleteChat, getChat, getMessages, saveChat, validChatId } from "@/lib/chats";

type Ctx = { params: Promise<{ id: string }> };
const missing = () => fail("Không tìm thấy cuộc trò chuyện.", 404);

export async function GET(req: NextRequest, { params }: Ctx) {
  return withUser(req, async (user) => {
    const { id } = await params;
    if (!validChatId(id) || !(await getChat(user.id, id))) return missing();
    return ok(await getMessages(user.id, id));
  });
}

/** Ghi câu hỏi đã mang sang claude.ai, hoặc câu trả lời dán về */
export async function POST(req: NextRequest, { params }: Ctx) {
  return withUser(req, async (user) => {
    const { id } = await params;
    if (!validChatId(id)) return missing();
    const b = await readBody(req);
    const question = text(b.question, 8000);
    const answer = text(b.answer, 60000);
    if (question) {
      await addQuestion(user.id, id, question);
    } else if (answer) {
      const saved = await addAnswer(user.id, id, { role: "assistant", content: answer, at: new Date().toISOString(), pasted: true });
      if (!saved) return fail("Không còn câu hỏi nào đang chờ câu trả lời.", 409);
    } else {
      return fail("Nội dung đang trống.");
    }
    return ok(await getMessages(user.id, id));
  });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  return withUser(req, async (user) => {
    const { id } = await params;
    const chat = validChatId(id) ? await getChat(user.id, id) : null;
    if (!chat) return missing();
    const title = text((await readBody(req)).title, 100);
    if (!title) return fail("Nhập tên cuộc trò chuyện.");
    await saveChat(user.id, { ...chat, title });
    return ok({ ...chat, title });
  });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  return withUser(req, async (user) => {
    const { id } = await params;
    if (!validChatId(id)) return missing();
    await deleteChat(user.id, id);
    return ok({ ok: true });
  });
}
