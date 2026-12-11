import type { NextRequest } from "next/server";
import { fail, ok, readBody, text, withUser } from "@/lib/api";
import { listAll, newId, nowTs, saveOne, setReadState } from "@/lib/db";
import { otherOf, type Message } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    const list = await listAll<Message>("messages");
    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return ok(list.slice(-500));
  });
}

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const b = await readBody(req);
    const body = text(b.text, 4000);
    if (!body) return fail("Nhập nội dung tin nhắn.");
    const msg: Message = {
      id: newId(),
      fromId: user.id,
      toId: otherOf(user.id),
      text: body,
      createdAt: nowTs(),
    };
    await saveOne("messages", msg);
    await setReadState(user.id, { messagesAt: msg.createdAt });
    return ok(msg, 201);
  });
}
