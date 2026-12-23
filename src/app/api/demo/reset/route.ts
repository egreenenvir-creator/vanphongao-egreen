import { connection, type NextRequest } from "next/server";
import { fail, ok, withUser } from "@/lib/api";
import { ensureDemoData, resetDemoData } from "@/lib/demo-data";
import { isDemo } from "@/lib/demo-mode";
import { kv } from "@/lib/store";

/** Kiểm tra bản demo đã bật và có dữ liệu mẫu chưa; không trả về nội dung dữ liệu */
export async function GET() {
  await connection();
  if (!isDemo()) return fail("Chỉ dùng được trên bản demo.", 404);
  await ensureDemoData();
  return ok({ demo: true, storage: kv().mode });
}

/** Đưa bản demo về dữ liệu mẫu ban đầu; không có tác dụng ngoài bản demo */
export async function POST(req: NextRequest) {
  if (!isDemo()) return fail("Chỉ dùng được trên bản demo.", 404);
  return withUser(req, async () => {
    await resetDemoData();
    return ok({ ok: true });
  });
}
