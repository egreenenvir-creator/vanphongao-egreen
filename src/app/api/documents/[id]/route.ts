import type { NextRequest } from "next/server";
import { fail, ok, readBody, withUser } from "@/lib/api";
import { applyDocument } from "@/lib/business-server";
import { getOne, logActivity, nowTs, removeOne, saveOne } from "@/lib/db";
import type { OfficeDoc } from "@/lib/types";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/documents/[id]">) {
  return withUser(req, async () => {
    const { id } = await ctx.params;
    const doc = await getOne<OfficeDoc>("documents", id);
    if (!doc) return fail("Không tìm thấy tài liệu này.", 404);
    const error = await applyDocument(doc, await readBody(req));
    if (error) return fail(error);
    doc.updatedAt = nowTs();
    return ok(await saveOne("documents", doc));
  });
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/documents/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const doc = await getOne<OfficeDoc>("documents", id);
    if (!doc) return fail("Không tìm thấy tài liệu này.", 404);
    if (doc.creatorId !== user.id) return fail("Chỉ người lưu tài liệu mới xoá được.", 403);
    await removeOne("documents", id);
    await logActivity(user.id, `${user.title} xoá tài liệu "${doc.title}"`, "/tai-lieu");
    return ok({ ok: true });
  });
}
