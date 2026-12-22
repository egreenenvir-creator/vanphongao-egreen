import type { NextRequest } from "next/server";
import { fail, ok, oneOf, readBody, safeLink, text, withUser } from "@/lib/api";
import { listAll, logActivity, newId, nextProjectCode, nowTs, saveOne } from "@/lib/db";
import { TEMPLATES, spreadDates } from "@/lib/projects";
import { isISODate, todayISO } from "@/lib/time";
import { TASK_CATEGORIES, isUserId, type Project, type Stage, type Task } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    const projects = await listAll<Project>("projects");
    projects.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return ok(projects);
  });
}

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const b = await readBody(req);
    const name = text(b.name, 200);
    if (!name) return fail("Nhập tên dự án.");
    const startDate = isISODate(b.startDate) ? b.startDate : undefined;
    const dueDate = isISODate(b.dueDate) ? b.dueDate : undefined;
    if (startDate && dueDate && dueDate < startDate) return fail("Hạn hoàn thành phải sau ngày bắt đầu.");
    if (text(b.link) && !safeLink(b.link)) return fail("Đường dẫn hồ sơ phải bắt đầu bằng https://");

    const template = TEMPLATES.find((t) => t.id === b.templateId);
    const now = nowTs();
    const projectId = newId();
    const managerId = isUserId(b.managerId) ? b.managerId : user.id;
    const category = template?.category ?? (oneOf(b.category, TASK_CATEGORIES) ? b.category : "Khác");

    const plan = template?.stages ?? [{ name: "Thực hiện", tasks: [] }];
    const stages: Stage[] = plan.map((s) => ({ id: newId(), name: s.name }));
    const steps = plan.flatMap((s, i) => s.tasks.map((title) => ({ title, stageId: stages[i].id })));
    const dates = spreadDates(startDate, dueDate, steps.length);

    const project: Project = {
      id: projectId,
      code: await nextProjectCode(todayISO().slice(0, 4)),
      name,
      client: text(b.client, 200),
      category,
      description: text(b.description, 5000),
      status: "active",
      managerId,
      creatorId: user.id,
      startDate,
      dueDate,
      link: safeLink(b.link),
      stages,
      payments: [],
      createdAt: now,
      updatedAt: now,
    };
    await saveOne("projects", project);
    await Promise.all(
      steps.map((s, i) => {
        const task: Task = {
          id: newId(),
          title: s.title,
          description: "",
          category,
          priority: "normal",
          status: "todo",
          progress: 0,
          assigneeId: managerId,
          creatorId: user.id,
          dueDate: dates[i],
          createdAt: now,
          updatedAt: now,
          comments: [],
          projectId,
          stageId: s.stageId,
          order: i + 1,
        };
        return saveOne("tasks", task);
      }),
    );
    await logActivity(user.id, `${user.title} tạo dự án ${project.code} "${name}"`, `/du-an?mo=${projectId}`);
    return ok(project, 201);
  });
}
