import type { NextRequest } from "next/server";
import { fail, ok, readBody, text, withUser } from "@/lib/api";
import { createCode, isCallback, originOf, resourceOf } from "@/lib/connect";

/** Người dùng bấm "Cho phép" hoặc "Không" ở trang /noi-claude */
export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const b = await readBody(req);
    const origin = originOf(req);
    const challenge = text(b.challenge, 200);
    if (!isCallback(b.redirectUri) || !/^[\w-]{43}$/.test(challenge)) return fail("Yêu cầu kết nối không hợp lệ. Thử thêm lại từ claude.ai.");
    if (b.resource && b.resource !== resourceOf(origin)) return fail("Địa chỉ kết nối không khớp với app này.");
    const back = new URL(b.redirectUri);
    if (b.allow === true) back.searchParams.set("code", await createCode(user.id, origin, b.redirectUri, challenge));
    else back.searchParams.set("error", "access_denied");
    if (typeof b.state === "string") back.searchParams.set("state", b.state);
    back.searchParams.set("iss", origin);
    return ok({ url: back.toString() });
  });
}
