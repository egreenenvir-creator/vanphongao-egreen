import type { NextRequest } from "next/server";
import { fail, ok, readBody, withUser } from "@/lib/api";
import { applyDeal } from "@/lib/business-server";
import { listAll, logActivity, newId, nextDealCode, nowTs, saveOne } from "@/lib/db";
import { todayISO } from "@/lib/time";
import type { Deal } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    const list = await listAll<Deal>("deals");
    return ok(list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  });
}

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const now = nowTs();
    const today = todayISO();
    const deal: Deal = {
      id: newId(),
      code: "",
      clientId: "",
      title: "",
      category: "Khác",
      stage: "draft",
      note: "",
      creatorId: user.id,
      createdAt: now,
      updatedAt: now,
    };
    const error = await applyDeal(deal, await readBody(req), today);
    if (error) return fail(error);
    deal.code = await nextDealCode(today.slice(0, 4));
    await saveOne("deals", deal);
    await logActivity(user.id, `${user.title} lập báo giá ${deal.code} "${deal.title}"`, `/khach-hang?xem=hop-dong&hd=${deal.id}`);
    return ok(deal, 201);
  });
}
