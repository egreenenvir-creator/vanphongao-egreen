import type { NextRequest } from "next/server";
import { fail, ok, readBody, withUser } from "@/lib/api";
import { applyCalc } from "@/lib/business-server";
import { listAll, logActivity, newId, nowTs, saveOne } from "@/lib/db";
import type { Calc } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    const list = await listAll<Calc>("calcs");
    return ok(list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  });
}

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const now = nowTs();
    const calc: Calc = { id: newId(), kind: "bang_tinh", name: "", data: {}, creatorId: user.id, createdAt: now, updatedAt: now };
    const error = await applyCalc(calc, await readBody(req));
    if (error) return fail(error);
    await saveOne("calcs", calc);
    await logActivity(user.id, `${user.title} lưu bản tính "${calc.name}"`, `/cong-cu?mo=${calc.id}`);
    return ok(calc, 201);
  });
}
