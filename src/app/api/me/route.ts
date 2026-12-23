import type { NextRequest } from "next/server";
import { ok, withUser } from "@/lib/api";
import { getAuthRecord } from "@/lib/auth";
import { aiLabel } from "@/lib/ai";
import { ensureDemoData } from "@/lib/demo-data";
import { isDemo } from "@/lib/demo-mode";
import { kv } from "@/lib/store";
import { PEOPLE, otherOf, type MeResponse } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async (user) => {
    const demo = isDemo();
    if (demo) await ensureDemoData();
    const rec = await getAuthRecord(user.id);
    const data: MeResponse = {
      user,
      other: PEOPLE[otherOf(user.id)],
      flags: { defaultPassword: !demo && !rec.changed, storage: kv().mode, ai: aiLabel(), demo },
    };
    return ok(data);
  });
}
