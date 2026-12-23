import type { NextRequest } from "next/server";
import { fail, ok, readBody, withUser } from "@/lib/api";
import { applyDeal } from "@/lib/business-server";
import { getOne, logActivity, nowTs, removeOne, saveOne } from "@/lib/db";
import { todayISO } from "@/lib/time";
import { DEAL_STAGE, type Client, type Deal } from "@/lib/types";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/deals/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const deal = await getOne<Deal>("deals", id);
    if (!deal) return fail("Không tìm thấy báo giá này.", 404);
    const before = deal.stage;
    const error = await applyDeal(deal, await readBody(req), todayISO());
    if (error) return fail(error);
    deal.updatedAt = nowTs();
    await saveOne("deals", deal);
    if (deal.stage !== before) {
      await logActivity(
        user.id,
        `${user.title} chuyển "${deal.title}" sang ${DEAL_STAGE[deal.stage].toLowerCase()}`,
        `/khach-hang?xem=hop-dong&hd=${id}`,
      );
      // Ký được hợp đồng thì khách đang chào trở thành khách đang làm
      const client = deal.stage === "signed" ? await getOne<Client>("clients", deal.clientId) : null;
      if (client?.status === "lead") await saveOne("clients", { ...client, status: "active", updatedAt: nowTs() });
    }
    return ok(deal);
  });
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/deals/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const deal = await getOne<Deal>("deals", id);
    if (!deal) return fail("Không tìm thấy báo giá này.", 404);
    if (deal.creatorId !== user.id) return fail("Chỉ người lập báo giá mới xoá được.", 403);
    await removeOne("deals", id);
    await logActivity(user.id, `${user.title} xoá báo giá "${deal.title}"`, "/khach-hang?xem=hop-dong");
    return ok({ ok: true });
  });
}
