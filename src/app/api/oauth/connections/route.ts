import type { NextRequest } from "next/server";
import { ok, readBody, text, withUser } from "@/lib/api";
import { disconnect, listConnections } from "@/lib/connect";

export async function GET(req: NextRequest) {
  return withUser(req, async (user) => ok(await listConnections(user.id)));
}

export async function DELETE(req: NextRequest) {
  return withUser(req, async (user) => {
    await disconnect(user.id, text((await readBody(req)).id, 40));
    return ok(await listConnections(user.id));
  });
}
