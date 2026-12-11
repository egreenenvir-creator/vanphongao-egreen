import type { NextRequest } from "next/server";
import { ok, withUser } from "@/lib/api";
import { getDoc, setDoc } from "@/lib/db";
import type { AiMessage } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async (user) => {
    const history = (await getDoc<AiMessage[]>(`ai:${user.id}`)) ?? [];
    return ok(history);
  });
}

export async function DELETE(req: NextRequest) {
  return withUser(req, async (user) => {
    await setDoc(`ai:${user.id}`, []);
    return ok({ ok: true });
  });
}
