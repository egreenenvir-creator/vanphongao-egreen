import type { NextRequest } from "next/server";
import { fail, ok, withUser } from "@/lib/api";
import { resetDemoData } from "@/lib/demo-data";
import { isDemo } from "@/lib/demo-mode";

/** Đưa bản demo về dữ liệu mẫu ban đầu; không có tác dụng ngoài bản demo */
export async function POST(req: NextRequest) {
  if (!isDemo()) return fail("Chỉ dùng được trên bản demo.", 404);
  return withUser(req, async () => {
    await resetDemoData();
    return ok({ ok: true });
  });
}
