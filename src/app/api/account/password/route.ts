import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { isDemo } from "@/lib/demo-mode";
import { fail, ok, readBody, withUser } from "@/lib/api";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
  setPassword,
  verifyPassword,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    if (isDemo()) return fail("Bản demo không dùng mật khẩu.");
    const b = await readBody<{ current?: unknown; next?: unknown }>(req);
    const current = typeof b.current === "string" ? b.current : "";
    const next = typeof b.next === "string" ? b.next : "";
    if (!(await verifyPassword(user.id, current))) return fail("Mật khẩu hiện tại không đúng.", 401);
    if (next.length < 8) return fail("Mật khẩu mới cần ít nhất 8 ký tự.");
    if (next === current) return fail("Mật khẩu mới phải khác mật khẩu hiện tại.");
    await setPassword(user.id, next);
    // Phiên cũ hết hiệu lực; cấp phiên mới cho thiết bị đang dùng
    (await cookies()).set(SESSION_COOKIE, await createSessionToken(user.id), sessionCookieOptions());
    return ok({ ok: true });
  });
}
