import type { NextRequest } from "next/server";
import { ok, withUser } from "@/lib/api";
import { getAuthRecord } from "@/lib/auth";
import { aiLabel } from "@/lib/ai";
import { kv } from "@/lib/store";
import { PEOPLE, otherOf, type MeResponse } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async (user) => {
    const rec = await getAuthRecord(user.id);
    const data: MeResponse = {
      user,
      other: PEOPLE[otherOf(user.id)],
      flags: { defaultPassword: !rec.changed, storage: kv().mode, ai: aiLabel() },
    };
    return ok(data);
  });
}
