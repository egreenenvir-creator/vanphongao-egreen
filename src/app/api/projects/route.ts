import type { NextRequest } from "next/server";
import { fail, ok, oneOf, readBody, safeLink, text, withUser } from "@/lib/api";
import { getOne, listAll, logActivity, newId, nextProjectCode, nowTs, saveOne } from "@/lib/db";
import { itemAmount } from "@/lib/deals";
import { TEMPLATES, spreadDates, stepNote, templateDays, type TemplateStep } from "@/lib/projects";
import { addDays, isISODate, todayISO } from "@/lib/time";
import { TASK_CATEGORIES, isUserId, type Deal, type Project, type Stage, type Task } from "@/lib/types";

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
    const givenDue = isISODate(b.dueDate) ? b.dueDate : undefined;
    if (startDate && givenDue && givenDue < startDate) return fail("Hạn hoàn thành phải sau ngày bắt đầu.");
    if (text(b.link) && !safeLink(b.link)) return fail("Đường dẫn hồ sơ phải bắt đầu bằng https://");

    const template = TEMPLATES.find((t) => t.id === b.templateId);
    // Không nhập hạn thì lấy theo số ngày của mẫu
    const dueDate = givenDue ?? (template && startDate ? addDays(startDate, templateDays(template)) : undefined);
    const now = nowTs();
    const projectId = newId();
    const managerId = isUserId(b.managerId) ? b.managerId : user.id;
    const category = template?.category ?? (oneOf(b.category, TASK_CATEGORIES) ? b.category : "Khác");

    const plan = template?.stages ?? [{ name: "Thực hiện", tasks: [] as TemplateStep[] }];
    const stages: Stage[] = plan.map((s) => ({ id: newId(), name: s.name }));
    const steps = plan.flatMap((s, i) => s.tasks.map((x) => ({ ...x, stageId: stages[i].id })));
    const dates = spreadDates(startDate, dueDate, steps.map((s) => s.days));

    // Mở dự án từ hợp đồng: mang theo giá trị hợp đồng để theo dõi thu tiền
    const deal = typeof b.dealId === "string" ? await getOne<Deal>("deals", b.dealId) : null;
    const item = deal?.items?.find((x) => x.id === b.dealItemId);
    if (deal?.items?.length) {
      if (deal.stage !== "signed" || item?.status !== "accepted") return fail("Chỉ mở dự án cho hạng mục khách đã chốt trong hợp đồng đã ký.");
      if (item.projectId && (await getOne<Project>("projects", item.projectId))) return fail("Hạng mục này đã có dự án.");
    }
    const value = item ? itemAmount(item) : deal?.value;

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
      payments: value
        ? [{ id: newId(), label: "Giá trị hợp đồng", amount: value, dueDate: deal?.endDate ?? dueDate }]
        : [],
      createdAt: now,
      updatedAt: now,
    };
    await saveOne("projects", project);
    if (deal) {
      const link = item ? { items: deal.items?.map((x) => (x.id === item.id ? { ...x, projectId } : x)) } : { projectId };
      await saveOne("deals", { ...deal, ...link, updatedAt: now });
    }
    await Promise.all(
      steps.map((s, i) => {
        const task: Task = {
          id: newId(),
          title: s.title,
          description: stepNote(s),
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
          checklist: s.sub?.map((title) => ({ id: newId(), title, done: false })),
        };
        return saveOne("tasks", task);
      }),
    );
    await logActivity(user.id, `${user.title} tạo dự án ${project.code} "${name}"`, `/du-an?mo=${projectId}`);
    return ok(project, 201);
  });
}
