import type { NextRequest } from "next/server";
import { ok, withUser } from "@/lib/api";
import { nowTs, setReadState } from "@/lib/db";

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    await setReadState(user.id, { messagesAt: nowTs() });
    return ok({ ok: true });
  });
}
