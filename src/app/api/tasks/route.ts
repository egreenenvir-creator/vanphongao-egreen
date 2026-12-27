import type { NextRequest } from "next/server";
import { parseChecklist, resolvePlacement } from "@/lib/project-server";
import { fail, ok, oneOf, readBody, text, withUser } from "@/lib/api";
import { listAll, logActivity, newId, nowTs, saveOne } from "@/lib/db";
import { isISODate } from "@/lib/time";
import { PEOPLE, PRIORITY, TASK_CATEGORIES, isUserId, type Task } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    const tasks = await listAll<Task>("tasks");
    tasks.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return ok(tasks);
  });
}

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const b = await readBody(req);
    const title = text(b.title, 200);
    if (!title) return fail("Nhập tên công việc.");
    const assigneeId = isUserId(b.assigneeId) ? b.assigneeId : user.id;
    const place = await resolvePlacement(b.projectId, b.stageId);
    if ("error" in place) return fail(place.error);
    const startDate = isISODate(b.startDate) ? b.startDate : undefined;
    const dueDate = isISODate(b.dueDate) ? b.dueDate : undefined;
    if (startDate && dueDate && dueDate < startDate) return fail("Hạn hoàn thành phải sau ngày bắt đầu.");
    const now = nowTs();
    const task: Task = {
      id: newId(),
      title,
      description: text(b.description, 5000),
      category: oneOf(b.category, TASK_CATEGORIES) ? b.category : "Khác",
      priority: oneOf(b.priority, PRIORITY) ? b.priority : "normal",
      status: "todo",
      progress: 0,
      assigneeId,
      creatorId: user.id,
      startDate,
      dueDate,
      checklist: parseChecklist(b.checklist),
      createdAt: now,
      updatedAt: now,
      comments: [],
      ...place,
    };
    await saveOne("tasks", task);
    await logActivity(
      user.id,
      assigneeId === user.id
        ? `${user.title} tạo việc "${title}"`
        : `${user.title} giao việc "${title}" cho ${PEOPLE[assigneeId].title}`,
      `/cong-viec?mo=${task.id}`,
    );
    return ok(task, 201);
  });
}
