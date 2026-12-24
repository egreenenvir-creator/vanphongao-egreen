import type { NextRequest } from "next/server";
import { fail, ok, readBody, withUser } from "@/lib/api";
import { applyCalc } from "@/lib/business-server";
import { getOne, logActivity, nowTs, removeOne, saveOne } from "@/lib/db";
import type { Calc } from "@/lib/types";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/calcs/[id]">) {
  return withUser(req, async () => {
    const { id } = await ctx.params;
    const calc = await getOne<Calc>("calcs", id);
    if (!calc) return fail("Không tìm thấy bản tính này.", 404);
    const error = await applyCalc(calc, { ...(await readBody(req)), kind: undefined });
    if (error) return fail(error);
    calc.updatedAt = nowTs();
    return ok(await saveOne("calcs", calc));
  });
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/calcs/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const calc = await getOne<Calc>("calcs", id);
    if (!calc) return fail("Không tìm thấy bản tính này.", 404);
    if (calc.creatorId !== user.id) return fail("Chỉ người lưu bản tính mới xoá được.", 403);
    await removeOne("calcs", id);
    await logActivity(user.id, `${user.title} xoá bản tính "${calc.name}"`, "/cong-cu");
    return ok({ ok: true });
  });
}
