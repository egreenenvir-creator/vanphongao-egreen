import type { NextRequest } from "next/server";
import { fail, ok, readBody, withUser } from "@/lib/api";
import { applyClient } from "@/lib/business-server";
import { getOne, listAll, logActivity, nowTs, removeOne, saveOne } from "@/lib/db";
import type { Client, Deal } from "@/lib/types";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/clients/[id]">) {
  return withUser(req, async () => {
    const { id } = await ctx.params;
    const client = await getOne<Client>("clients", id);
    if (!client) return fail("Không tìm thấy khách hàng này.", 404);
    const error = applyClient(client, await readBody(req));
    if (error) return fail(error);
    client.updatedAt = nowTs();
    return ok(await saveOne("clients", client));
  });
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/clients/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const client = await getOne<Client>("clients", id);
    if (!client) return fail("Không tìm thấy khách hàng này.", 404);
    if (client.creatorId !== user.id) return fail("Chỉ người thêm khách hàng mới xoá được.", 403);
    if ((await listAll<Deal>("deals")).some((d) => d.clientId === id)) {
      return fail("Khách hàng còn báo giá hoặc hợp đồng nên chưa xoá được. Có thể chuyển sang Tạm ngưng.");
    }
    await removeOne("clients", id);
    await logActivity(user.id, `${user.title} xoá khách hàng "${client.name}"`, "/khach-hang");
    return ok({ ok: true });
  });
}
