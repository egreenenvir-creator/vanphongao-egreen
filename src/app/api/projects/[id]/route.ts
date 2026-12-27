import type { NextRequest } from "next/server";
import { fail, ok, oneOf, readBody, safeLink, text, withUser } from "@/lib/api";
import { getOne, listAll, logActivity, nowTs, removeOne, saveOne } from "@/lib/db";
import { parseCosts, parsePayments, parseStages } from "@/lib/project-server";
import { isISODate } from "@/lib/time";
import { parseAmount } from "@/lib/validate";
import { PROJECT_STATUS, TASK_CATEGORIES, isUserId, type Project, type Task } from "@/lib/types";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/projects/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const project = await getOne<Project>("projects", id);
    if (!project) return fail("Không tìm thấy dự án này.", 404);
    const b = await readBody(req);
    const before = project.status;
    const costsBefore = new Set(project.costs?.map((c) => c.id));
    const paidBefore = new Set(project.payments.filter((p) => p.paidAt).map((p) => p.id));

    if ("name" in b) {
      const name = text(b.name, 200);
      if (!name) return fail("Tên dự án không được để trống.");
      project.name = name;
    }
    if ("client" in b) project.client = text(b.client, 200);
    if ("description" in b) project.description = text(b.description, 5000);
    if (oneOf(b.category, TASK_CATEGORIES)) project.category = b.category;
    if (isUserId(b.managerId)) project.managerId = b.managerId;
    if ("startDate" in b) project.startDate = isISODate(b.startDate) ? b.startDate : undefined;
    if ("dueDate" in b) project.dueDate = isISODate(b.dueDate) ? b.dueDate : undefined;
    if (project.startDate && project.dueDate && project.dueDate < project.startDate) {
      return fail("Hạn hoàn thành phải sau ngày bắt đầu.");
    }
    if ("link" in b) {
      if (text(b.link) && !safeLink(b.link)) return fail("Đường dẫn hồ sơ phải bắt đầu bằng https://");
      project.link = safeLink(b.link);
    }
    if ("stages" in b) {
      const stages = parseStages(b.stages, project.stages);
      if (!stages.length) return fail("Dự án cần ít nhất một giai đoạn.");
      const keep = new Set(stages.map((s) => s.id));
      const tasks = await listAll<Task>("tasks");
      if (tasks.some((t) => t.projectId === id && t.stageId && !keep.has(t.stageId))) {
        return fail("Giai đoạn còn công việc nên chưa bỏ được. Chuyển hoặc xoá các việc đó trước.");
      }
      project.stages = stages;
    }
    if ("payments" in b) project.payments = parsePayments(b.payments, project.payments);
    if ("budget" in b) project.budget = parseAmount(b.budget) || undefined;
    if ("costs" in b) {
      const costs = parseCosts(b.costs, project.costs);
      if (typeof costs === "string") return fail(costs);
      project.costs = costs;
    }
    if (oneOf(b.status, PROJECT_STATUS)) {
      project.status = b.status;
      project.completedAt = b.status === "done" ? (project.completedAt ?? nowTs()) : undefined;
    }
    project.updatedAt = nowTs();
    await saveOne("projects", project);

    const link = `/du-an?mo=${id}`;
    if (before !== project.status) {
      await logActivity(
        user.id,
        `${user.title} chuyển dự án "${project.name}" sang ${PROJECT_STATUS[project.status].toLowerCase()}`,
        link,
      );
    }
    for (const p of project.payments) {
      if (p.paidAt && !paidBefore.has(p.id)) {
        await logActivity(user.id, `${user.title} ghi nhận đã thu ${p.label} của "${project.name}"`, link);
      }
    }
    for (const c of project.costs ?? []) {
      if (!costsBefore.has(c.id)) await logActivity(user.id, `${user.title} ghi khoản chi "${c.label}" của "${project.name}"`, link);
    }
    return ok(project);
  });
}

/** Xoá dự án: việc chưa bắt đầu bị xoá theo, việc đã làm được giữ lại trong mục Công việc */
export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/projects/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const project = await getOne<Project>("projects", id);
    if (!project) return fail("Không tìm thấy dự án này.", 404);
    if (project.creatorId !== user.id) return fail("Chỉ người tạo dự án mới xoá được.", 403);
    const tasks = (await listAll<Task>("tasks")).filter((t) => t.projectId === id);
    for (const t of tasks) {
      const untouched = t.creatorId === user.id && t.status === "todo" && t.progress === 0 && t.comments.length === 0;
      if (untouched) await removeOne("tasks", t.id);
      else await saveOne("tasks", { ...t, projectId: undefined, stageId: undefined, order: undefined });
    }
    await removeOne("projects", id);
    await logActivity(user.id, `${user.title} xoá dự án "${project.name}"`, "/du-an");
    return ok({ ok: true });
  });
}
