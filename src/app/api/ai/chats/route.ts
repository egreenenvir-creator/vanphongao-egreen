import type { NextRequest } from "next/server";
import { ok, withUser } from "@/lib/api";
import { listChats } from "@/lib/chats";

export async function GET(req: NextRequest) {
  return withUser(req, async (user) => ok(await listChats(user.id)));
}
