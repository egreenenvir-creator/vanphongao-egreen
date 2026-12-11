import type { NextRequest } from "next/server";
import { fail, ok, readBody, text, withUser } from "@/lib/api";
import { getOne, nowTs, removeOne, saveOne } from "@/lib/db";
import type { Post } from "@/lib/types";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/posts/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const post = await getOne<Post>("posts", id);
    if (!post) return fail("Không tìm thấy thông báo này.", 404);
    const b = await readBody(req);
    // Ghim/bỏ ghim: ai cũng được. Sửa nội dung: chỉ người đăng.
    if (typeof b.pinned === "boolean") post.pinned = b.pinned;
    if ("title" in b || "content" in b) {
      if (post.authorId !== user.id) return fail("Chỉ người đăng mới sửa được nội dung.", 403);
      if ("title" in b) {
        const t = text(b.title, 200);
        if (!t) return fail("Tiêu đề không được để trống.");
        post.title = t;
      }
      if ("content" in b) post.content = text(b.content, 8000);
    }
    post.updatedAt = nowTs();
    await saveOne("posts", post);
    return ok(post);
  });
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/posts/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const post = await getOne<Post>("posts", id);
    if (!post) return fail("Không tìm thấy thông báo này.", 404);
    if (post.authorId !== user.id) return fail("Chỉ người đăng mới xoá được.", 403);
    await removeOne("posts", id);
    return ok({ ok: true });
  });
}
