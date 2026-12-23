import type { NextRequest } from "next/server";
import { fail, ok, readBody, withUser } from "@/lib/api";
import { applyClient } from "@/lib/business-server";
import { listAll, logActivity, newId, nextClientCode, nowTs, saveOne } from "@/lib/db";
import type { Client } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    const list = await listAll<Client>("clients");
    return ok(list.sort((a, b) => a.name.localeCompare(b.name, "vi")));
  });
}

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const now = nowTs();
    const client: Client = {
      id: newId(),
      code: "",
      name: "",
      status: "lead",
      contacts: [],
      note: "",
      creatorId: user.id,
      createdAt: now,
      updatedAt: now,
    };
    const error = applyClient(client, await readBody(req));
    if (error) return fail(error);
    client.code = await nextClientCode();
    await saveOne("clients", client);
    await logActivity(user.id, `${user.title} thêm khách hàng "${client.name}"`, `/khach-hang?mo=${client.id}`);
    return ok(client, 201);
  });
}
