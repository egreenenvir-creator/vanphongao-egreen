import type { NextRequest } from "next/server";
import { fail, ok, readBody, text, withUser } from "@/lib/api";
import { listAll, logActivity, newId, nowTs, saveOne } from "@/lib/db";
import type { Post } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    const list = await listAll<Post>("posts");
    list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
    return ok(list);
  });
}

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const b = await readBody(req);
    const title = text(b.title, 200);
    const content = text(b.content, 8000);
    if (!title) return fail("Nhập tiêu đề thông báo.");
    const now = nowTs();
    const post: Post = {
      id: newId(),
      authorId: user.id,
      title,
      content,
      pinned: b.pinned === true,
      createdAt: now,
      updatedAt: now,
    };
    await saveOne("posts", post);
    await logActivity(user.id, `${user.title} đăng thông báo "${title}"`, "/trao-doi?xem=bang-tin");
    return ok(post, 201);
  });
}
