import type { NextRequest } from "next/server";
import { fail, ok, readBody, text, withUser } from "@/lib/api";
import { getOne, logActivity, newId, nowTs, saveOne } from "@/lib/db";
import type { Task } from "@/lib/types";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/tasks/[id]/comments">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const task = await getOne<Task>("tasks", id);
    if (!task) return fail("Không tìm thấy công việc này.", 404);
    const b = await readBody(req);
    const body = text(b.text, 3000);
    if (!body) return fail("Nhập nội dung trao đổi.");
    task.comments.push({ id: newId(), authorId: user.id, text: body, createdAt: nowTs() });
    task.updatedAt = nowTs();
    await saveOne("tasks", task);
    await logActivity(user.id, `${user.title} bình luận trong "${task.title}"`, `/cong-viec?mo=${task.id}`);
    return ok(task, 201);
  });
}
