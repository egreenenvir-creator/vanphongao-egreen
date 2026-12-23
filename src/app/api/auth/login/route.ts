import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { fail, ok, readBody } from "@/lib/api";
import {
  SESSION_COOKIE,
  clearLoginFails,
  createSessionToken,
  loginLockedMinutes,
  recordLoginFail,
  sessionCookieOptions,
  verifyPassword,
} from "@/lib/auth";
import { ensureSeed } from "@/lib/db";
import { ensureDemoData } from "@/lib/demo-data";
import { isDemo } from "@/lib/demo-mode";
import { PEOPLE, isUserId } from "@/lib/types";

export async function POST(req: NextRequest) {
  const body = await readBody<{ userId?: unknown; password?: unknown }>(req);
  if (!isUserId(body.userId)) return fail("Chọn người đăng nhập.");
  if (isDemo()) {
    await ensureDemoData();
    (await cookies()).set(SESSION_COOKIE, await createSessionToken(body.userId), sessionCookieOptions());
    return ok({ user: PEOPLE[body.userId] });
  }
  const password = typeof body.password === "string" ? body.password : "";
  if (!password) return fail("Nhập mật khẩu.");

  const locked = await loginLockedMinutes(body.userId);
  if (locked > 0) return fail(`Đăng nhập sai nhiều lần. Thử lại sau ${locked} phút.`, 429);

  if (!(await verifyPassword(body.userId, password))) {
    await recordLoginFail(body.userId);
    await new Promise((r) => setTimeout(r, 500));
    return fail("Mật khẩu không đúng.", 401);
  }

  await clearLoginFails(body.userId);
  await ensureSeed();
  const token = await createSessionToken(body.userId);
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
  return ok({ user: PEOPLE[body.userId] });
}
