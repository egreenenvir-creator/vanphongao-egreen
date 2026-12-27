import type { NextRequest } from "next/server";
import { ok, withUser } from "@/lib/api";
import { getReadState, listAll } from "@/lib/db";
import { buildOverview } from "@/lib/overview";
import { attention, projectStats } from "@/lib/projects";
import { addDays, todayISO } from "@/lib/time";
import type {
  Activity,
  Approval,
  CalEvent,
  Message,
  OfficeDoc,
  Project,
  ProjectCard,
  SummaryResponse,
  Task,
  UpcomingItem,
} from "@/lib/types";
import { DOC_REMIND_DAYS } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async (user) => {
    const today = todayISO();
    const horizon = addDays(today, 14);
    const [tasks, approvals, events, activity, messages, read, projects, documents] = await Promise.all([
      listAll<Task>("tasks"),
      listAll<Approval>("approvals"),
      listAll<CalEvent>("events"),
      listAll<Activity>("activity"),
      listAll<Message>("messages"),
      getReadState(user.id),
      listAll<Project>("projects"),
      listAll<OfficeDoc>("documents"),
    ]);

    const myOpenTasks = tasks
      .filter((t) => t.assigneeId === user.id && t.status !== "done")
      .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
    const overdueCount = myOpenTasks.filter((t) => t.dueDate && t.dueDate < today).length;

    const pendingForMe = approvals
      .filter((a) => a.approverId === user.id && a.status === "pending")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const needRevision = approvals.filter((a) => a.submitterId === user.id && a.status === "revise");
    const mySubmittedPending = approvals.filter(
      (a) => a.submitterId === user.id && a.status === "pending",
    ).length;

    const mine = (e: CalEvent) => e.participants.includes(user.id);
    const todayEvents = events
      .filter((e) => e.date === today && mine(e))
      .sort((a, b) => (a.start ?? "99").localeCompare(b.start ?? "99"));

    const upcoming: UpcomingItem[] = [];
    for (const t of tasks) {
      if (t.status !== "done" && t.dueDate && t.dueDate <= horizon) {
        upcoming.push({
          kind: "task",
          id: t.id,
          title: t.title,
          date: t.dueDate,
          ownerId: t.assigneeId,
          link: `/cong-viec?mo=${t.id}`,
        });
      }
    }
    for (const e of events) {
      if (e.date > today && e.date <= horizon && mine(e)) {
        upcoming.push({
          kind: "event",
          id: e.id,
          title: e.title,
          date: e.date,
          start: e.start,
          type: e.type,
          link: `/lich?ngay=${e.date}`,
        });
      }
    }
    for (const a of approvals) {
      if (a.status === "pending" && a.dueDate && a.dueDate <= horizon) {
        upcoming.push({
          kind: "approval",
          id: a.id,
          title: `Duyệt ${a.code}: ${a.title}`,
          date: a.dueDate,
          ownerId: a.approverId,
          link: `/trinh-ky?mo=${a.id}`,
        });
      }
    }
    const activeProjects = projects.filter((p) => p.status === "active");
    for (const p of activeProjects) {
      if (p.dueDate && p.dueDate <= horizon) {
        upcoming.push({
          kind: "project",
          id: p.id,
          title: `${p.code}: ${p.name}`,
          date: p.dueDate,
          ownerId: p.managerId,
          link: `/du-an?mo=${p.id}`,
        });
      }
    }
    // Tiền chưa thu vẫn cần nhắc cả khi dự án đã tạm dừng hoặc hoàn thành
    for (const p of projects) {
      for (const pay of p.payments) {
        if (!pay.paidAt && pay.dueDate && pay.dueDate <= horizon) {
          upcoming.push({
            kind: "payment",
            id: pay.id,
            title: `Thu tiền ${pay.label}: ${p.name}`,
            date: pay.dueDate,
            link: `/du-an?mo=${p.id}`,
          });
        }
      }
    }
    for (const d of documents) {
      if (d.expiresAt && d.expiresAt <= addDays(today, DOC_REMIND_DAYS)) {
        upcoming.push({
          kind: "document",
          id: d.id,
          title: d.title,
          date: d.expiresAt,
          link: `/tai-lieu?mo=${d.id}`,
        });
      }
    }
    upcoming.sort((a, b) => (a.date + (a.start ?? "")).localeCompare(b.date + (b.start ?? "")));

    const sortedActivity = activity.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const since = read.activityAt ?? "";
    const unreadActivity = sortedActivity.filter(
      (a) => a.actorId !== user.id && a.createdAt > since,
    ).length;

    const msgSince = read.messagesAt ?? "";
    const unreadMessages = messages.filter((m) => m.toId === user.id && m.createdAt > msgSince).length;

    const cards = activeProjects
      .map((p) => {
        const st = projectStats(p, tasks, today);
        const { score, reasons } = attention(p, st, today);
        const card: ProjectCard = {
          id: p.id,
          code: p.code,
          name: p.name,
          client: p.client,
          progress: st.progress,
          expected: st.expected,
          overdue: st.overdue,
          nextTask: st.next?.title,
          schedule: st.schedule,
          dueDate: p.dueDate,
          reasons,
        };
        return { score, card };
      })
      .sort((a, b) => b.score - a.score || (a.card.dueDate ?? "9999").localeCompare(b.card.dueDate ?? "9999"));

    const data: SummaryResponse = {
      today,
      myOpenTasks,
      overdueCount,
      pendingForMe,
      needRevision,
      mySubmittedPending,
      todayEvents,
      upcoming: upcoming.slice(0, 30),
      activity: sortedActivity.slice(0, 30),
      unreadActivity,
      unreadMessages,
      projects: cards.slice(0, 4).map((x) => x.card),
      focus: cards[0]?.score ? cards[0].card : undefined,
      overview: buildOverview(tasks, projects, today),
    };
    return ok(data);
  });
}
