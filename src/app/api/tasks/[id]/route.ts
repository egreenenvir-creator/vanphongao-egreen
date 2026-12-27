import type { NextRequest } from "next/server";
import { parseChecklist, resolvePlacement } from "@/lib/project-server";
import { fail, ok, oneOf, readBody, text, withUser } from "@/lib/api";
import { getOne, logActivity, nowTs, removeOne, saveOne } from "@/lib/db";
import { checklistProgress } from "@/lib/projects";
import { isISODate } from "@/lib/time";
import {
  PEOPLE,
  PRIORITY,
  TASK_CATEGORIES,
  TASK_STATUS,
  isUserId,
  type Task,
} from "@/lib/types";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/tasks/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const task = await getOne<Task>("tasks", id);
    if (!task) return fail("Không tìm thấy công việc này.", 404);
    const b = await readBody(req);
    const before = { ...task };

    if ("title" in b) {
      const t = text(b.title, 200);
      if (!t) return fail("Tên công việc không được để trống.");
      task.title = t;
    }
    if ("description" in b) task.description = text(b.description, 5000);
    if (oneOf(b.category, TASK_CATEGORIES)) task.category = b.category;
    if (oneOf(b.priority, PRIORITY)) task.priority = b.priority;
    if (isUserId(b.assigneeId)) task.assigneeId = b.assigneeId;
    if ("dueDate" in b) task.dueDate = isISODate(b.dueDate) ? b.dueDate : undefined;
    if ("startDate" in b) task.startDate = isISODate(b.startDate) ? b.startDate : undefined;
    if (task.startDate && task.dueDate && task.dueDate < task.startDate) {
      return fail("Hạn hoàn thành phải sau ngày bắt đầu.");
    }
    if ("checklist" in b) {
      task.checklist = parseChecklist(b.checklist, task.checklist);
      // Xong việc nhỏ đầu tiên thì việc tự chuyển sang Đang làm
      if (task.status === "todo" && task.checklist.some((x) => x.done)) task.status = "doing";
    }
    if (typeof b.progress === "number" && Number.isFinite(b.progress)) {
      task.progress = Math.max(0, Math.min(100, Math.round(b.progress)));
    }
    if (oneOf(b.status, TASK_STATUS)) {
      task.status = b.status;
      if (b.status === "done") {
        task.progress = 100;
        task.completedAt = nowTs();
      } else {
        task.completedAt = undefined;
        if (task.progress === 100) task.progress = 90;
      }
    }
    if (task.checklist?.length && task.status !== "done") task.progress = checklistProgress(task.checklist);
    if ("projectId" in b || "stageId" in b) {
      const place = await resolvePlacement("projectId" in b ? b.projectId : task.projectId, b.stageId);
      if ("error" in place) return fail(place.error);
      if (place.projectId !== task.projectId || place.stageId !== task.stageId) {
        task.projectId = place.projectId;
        task.stageId = place.stageId;
        task.order = place.order;
      }
    }
    task.updatedAt = nowTs();
    await saveOne("tasks", task);

    const link = `/cong-viec?mo=${task.id}`;
    if (before.status !== task.status) {
      await logActivity(
        user.id,
        `${user.title} chuyển "${task.title}" sang ${TASK_STATUS[task.status].toLowerCase()}`,
        link,
      );
    } else if (before.assigneeId !== task.assigneeId) {
      await logActivity(
        user.id,
        `${user.title} giao lại "${task.title}" cho ${PEOPLE[task.assigneeId].title}`,
        link,
      );
    } else if (before.dueDate !== task.dueDate && task.dueDate) {
      await logActivity(user.id, `${user.title} đổi hạn "${task.title}"`, link);
    }
    return ok(task);
  });
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/tasks/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const task = await getOne<Task>("tasks", id);
    if (!task) return fail("Không tìm thấy công việc này.", 404);
    if (task.creatorId !== user.id) return fail("Chỉ người tạo việc mới xoá được.", 403);
    await removeOne("tasks", id);
    await logActivity(user.id, `${user.title} xoá việc "${task.title}"`, "/cong-viec");
    return ok({ ok: true });
  });
}
