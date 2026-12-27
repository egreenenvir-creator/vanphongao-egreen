"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import { useMe } from "../AppShell";
import { api, fetcher, refresh, toast, toastError } from "../client";
import { useUrlState, useUrlUpdate } from "../hooks";
import { IconArrowLeft, IconCheck, IconPlus, IconTrash } from "../icons";
import { Avatar, Button, Chip, Empty, Field, Loading, Modal, PersonPicker, cx, inputBase, inputCls } from "../ui";
import Gantt from "./Gantt";
import ProjectCosts from "./ProjectCosts";
import { CreateTask, TaskDetail } from "./Tasks";
import { TEMPLATES, paymentTotals, projectStats, templateDays, type ProjectStats } from "@/lib/projects";
import {
  PEOPLE,
  PROJECT_STATUS,
  SCHEDULE,
  TASK_CATEGORIES,
  type Calc,
  type Client,
  type Payment,
  type Project,
  type ProjectStatus,
  type Schedule,
  type Stage,
  type Task,
  type UserId,
} from "@/lib/types";
import { CALC_KINDS } from "@/lib/calc";
import { addDays, digits, dueInfo, fmtDate, fmtDateShort, fmtMoney, todayISO } from "@/lib/time";

const KEY = "/api/projects";
const TASKS = "/api/tasks";

const STATUS_TONE: Record<ProjectStatus, "water" | "amber" | "leaf"> = {
  active: "water",
  paused: "amber",
  done: "leaf",
};

const CLOSE_CREATE = { tao: null, hopdong: null, hangmuc: null, mau: null, ten: null, khach: null, tien: null };

export default function ProjectsView() {
  const { data: projects } = useSWR<Project[]>(KEY, fetcher, { refreshInterval: 20000 });
  const { data: tasks } = useSWR<Task[]>(TASKS, fetcher, { refreshInterval: 20000 });
  const [openId, setOpenId] = useUrlState("mo");
  const [creating, setCreating] = useUrlState("tao");
  const updateUrl = useUrlUpdate();

  if (!projects || !tasks) return <Loading rows={5} />;
  const open = projects.find((p) => p.id === openId);
  if (open) return <ProjectDetail key={open.id} project={open} tasks={tasks} onBack={() => setOpenId(null)} />;

  return (
    <>
      <ProjectList projects={projects} tasks={tasks} onOpen={setOpenId} onCreate={() => setCreating("1")} />
      {creating !== null && (
        <CreateProject onClose={() => updateUrl(CLOSE_CREATE)} />
      )}
    </>
  );
}

/* ---------------- Thanh tiến độ ----------------
   Phần tô là tiến độ thực tế, vạch đứng là mức nên đạt theo thời gian đã qua. */

export function ProgressBar({ value, expected, className }: { value: number; expected?: number; className?: string }) {
  const late = expected !== undefined && value < expected;
  return (
    <span
      className={cx("flex items-center gap-3", className)}
      title={expected !== undefined ? `Đã làm ${value}%, thời gian đã qua ${expected}%` : `Đã làm ${value}%`}
    >
      <span className="relative h-2 flex-1 rounded-full bg-line-2">
        <span
          className={cx("bar-fill block h-full rounded-full", value === 100 ? "bg-leaf" : late ? "bg-amber" : "bg-sprout")}
          style={{ width: `${value}%` }}
        />
        {expected !== undefined && value < 100 && (
          <span
            className="absolute -top-1 h-4 w-0.5 rounded-full bg-ink-2"
            style={{ left: `calc(${expected}% - 1px)` }}
          />
        )}
      </span>
      <span className="w-9 text-right text-xs font-medium text-ink-2">{value}%</span>
    </span>
  );
}

const SCHEDULE_TONE: Record<Schedule, "rust" | "leaf" | "water" | "neutral"> = {
  late: "rust",
  ontrack: "leaf",
  early: "water",
  waiting: "neutral",
};

export function ScheduleChip({ value }: { value?: Schedule }) {
  return value ? <Chip tone={SCHEDULE_TONE[value]}>{SCHEDULE[value]}</Chip> : null;
}

/* ---------------- Danh sách ---------------- */

type Filter = "active" | "late" | "paused" | "done" | "all";

function ProjectList({
  projects,
  tasks,
  onOpen,
  onCreate,
}: {
  projects: Project[];
  tasks: Task[];
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("active");
  const [q, setQ] = useState("");
  const today = todayISO();

  const rows = useMemo(
    () =>
      projects.map((p) => {
        const st = projectStats(p, tasks, today);
        const late = p.status === "active" && (st.overdue > 0 || (!!p.dueDate && p.dueDate < today));
        return { p, st, late };
      }),
    [projects, tasks, today],
  );

  const match = (f: Filter, r: (typeof rows)[number]) => f === "all" || (f === "late" ? r.late : r.p.status === f);
  const term = q.trim().toLowerCase();
  const shown = rows
    .filter((r) => match(filter, r))
    .filter((r) => !term || `${r.p.code} ${r.p.name} ${r.p.client}`.toLowerCase().includes(term))
    .sort((a, b) => (a.p.dueDate ?? "9999").localeCompare(b.p.dueDate ?? "9999"));

  if (projects.length === 0) {
    return (
      <Empty
        title="Chưa có dự án nào."
        text="Mỗi hồ sơ môi trường hoặc công trình là một dự án. Chọn mẫu quy trình có sẵn để tạo luôn các giai đoạn và công việc."
        action={
          <Button variant="primary" icon={<IconPlus size={17} />} onClick={onCreate}>
            Tạo dự án đầu tiên
          </Button>
        }
      />
    );
  }

  const tabs: { value: Filter; label: string }[] = [
    { value: "active", label: "Đang làm" },
    { value: "late", label: "Có việc trễ" },
    { value: "paused", label: "Tạm dừng" },
    { value: "done", label: "Hoàn thành" },
    { value: "all", label: "Tất cả" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm theo tên, mã, khách hàng…"
          className={cx(inputBase, "h-10 w-full py-0 text-sm md:max-w-xs")}
          aria-label="Tìm dự án"
        />
        <span className="hidden flex-1 md:block" />
        <Button variant="primary" icon={<IconPlus size={17} />} onClick={onCreate}>
          Tạo dự án
        </Button>
      </div>

      <div className="scroll-thin -mx-4 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-5" role="group" aria-label="Lọc dự án">
          {tabs.map((t) => {
            const n = rows.filter((r) => match(t.value, r)).length;
            const on = filter === t.value;
            return (
              <button
                key={t.value}
                onClick={() => setFilter(t.value)}
                aria-pressed={on}
                className={cx(
                  "-mb-px shrink-0 border-b-2 pt-1 pb-2.5 text-sm whitespace-nowrap",
                  on ? "border-deep font-semibold text-deep" : "border-transparent text-ink-2 hover:text-ink",
                )}
              >
                {t.label} <span className={cx("text-xs", t.value === "late" && n > 0 ? "text-rust" : "text-muted")}>{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      {shown.length === 0 ? (
        <Empty title="Không có dự án nào khớp bộ lọc." />
      ) : (
        <ul className="divide-y divide-line-2 overflow-hidden rounded-xl border border-line bg-white">
          {shown.map(({ p, st, late }) => (
            <li key={p.id}>
              <button
                onClick={() => onOpen(p.id)}
                className="grid w-full grid-cols-1 gap-x-6 gap-y-2.5 px-4 py-3.5 text-left hover:bg-water-2 md:grid-cols-[minmax(0,1fr)_240px_132px] md:items-center"
              >
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="font-medium leading-snug">{p.name}</span>
                    <ScheduleChip value={st.schedule} />
                  </span>
                  <span className="mt-0.5 block truncate text-[13px] text-muted">
                    {p.code}
                    {p.client && `, ${p.client}`}
                  </span>
                  {p.status === "active" && st.next && (
                    <span className="mt-1 block truncate text-[13px] text-ink-2">Tiếp theo: {st.next.title}</span>
                  )}
                </span>
                <span>
                  <ProgressBar value={st.progress} expected={st.expected} />
                  <span className="mt-1 block text-xs text-muted">
                    {st.total ? `${st.done}/${st.total} việc xong` : "Chưa có việc"}
                    {st.overdue > 0 && <span className="text-rust">, {st.overdue} việc trễ</span>}
                  </span>
                </span>
                <span className="flex items-center gap-2 md:justify-end">
                  <ProjectDue project={p} late={late} />
                  <Avatar person={PEOPLE[p.managerId]} size={26} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProjectDue({ project, late }: { project: Project; late?: boolean }) {
  if (project.status !== "active") return <Chip tone={STATUS_TONE[project.status]}>{PROJECT_STATUS[project.status]}</Chip>;
  if (!project.dueDate) return <Chip tone={late ? "rust" : "neutral"}>{late ? "Có việc trễ" : "Chưa đặt hạn"}</Chip>;
  const d = dueInfo(project.dueDate, todayISO());
  return <Chip tone={d.tone === "over" ? "rust" : d.tone === "later" ? "neutral" : "amber"}>{d.text}</Chip>;
}

/* ---------------- Tạo dự án ---------------- */

function CreateProject({ onClose }: { onClose: () => void }) {
  const me = useMe();
  const update = useUrlUpdate();
  // Mở từ một hợp đồng thì điền sẵn tên và khách hàng
  const params = useSearchParams();
  const dealId = params.get("hopdong");
  const { data: clients } = useSWR<Client[]>("/api/clients", fetcher);
  const empty = {
    templateId: dealId ? (params.get("mau") ?? TEMPLATES[0].id) : TEMPLATES[0].id,
    category: "Khác",
    name: dealId ? (params.get("ten") ?? "") : "",
    client: dealId ? (params.get("khach") ?? "") : "",
    startDate: todayISO(),
    dueDate: "",
    managerId: me.user.id as UserId,
    link: "",
  };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const template = TEMPLATES.find((t) => t.id === f.templateId);
  const steps = template?.stages.reduce((n, s) => n + s.tasks.length, 0) ?? 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const p = await api<Project>(KEY, { method: "POST", body: { ...f, dealId: dealId ?? undefined, dealItemId: params.get("hangmuc") ?? undefined } });
      toast(`Đã tạo dự án ${p.code}`);
      refresh(KEY, TASKS, "/api/deals");
      update({ ...CLOSE_CREATE, mo: p.id });
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Tạo dự án"
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" type="submit" form="create-project" busy={busy} disabled={!f.name.trim()}>
            Tạo dự án
          </Button>
        </>
      }
    >
      <form id="create-project" onSubmit={submit} className="space-y-4">
        <Field label="Mẫu quy trình">
          <select className={inputCls} value={f.templateId} onChange={(e) => setF({ ...f, templateId: e.target.value })}>
            {TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
            <option value="">Không dùng mẫu</option>
          </select>
        </Field>
        {template ? (
          <div className="rounded-lg bg-water-2 px-3.5 py-3 text-sm">
            <p className="font-medium">
              Tạo sẵn {template.stages.length} giai đoạn, {steps} việc
            </p>
            <p className="mt-1 text-ink-2">{template.stages.map((s) => s.name).join(" → ")}</p>
            <details className="mt-2">
              <summary className="cursor-pointer font-medium text-water-strong">Xem từng bước</summary>
              <ol className="mt-2 space-y-1.5">
                {template.stages.map((s) => (
                  <li key={s.name}>
                    <p className="font-medium">{s.name}</p>
                    <ul>
                      {s.tasks.map((x) => (
                        <li key={x.title} className="flex justify-between gap-3 text-ink-2">
                          <span>{x.title}</span>
                          <span className="shrink-0 tabular-nums">{x.days} ngày</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            </details>
          </div>
        ) : (
          <Field label="Lĩnh vực">
            <select className={inputCls} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              {TASK_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Tên dự án">
          <input
            autoFocus
            className={inputCls}
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            placeholder="Ví dụ: Giấy phép môi trường nhà máy A"
          />
        </Field>
        <Field label="Khách hàng">
          <input
            list="khach-hang"
            className={inputCls}
            value={f.client}
            onChange={(e) => setF({ ...f, client: e.target.value })}
          />
          <datalist id="khach-hang">
            {clients?.map((c) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày bắt đầu">
            <input
              type="date"
              className={inputCls}
              value={f.startDate}
              onChange={(e) => setF({ ...f, startDate: e.target.value })}
            />
          </Field>
          <Field label="Hạn hoàn thành">
            <input
              type="date"
              min={f.startDate || undefined}
              className={inputCls}
              value={f.dueDate}
              onChange={(e) => setF({ ...f, dueDate: e.target.value })}
            />
          </Field>
        </div>
        {template && (
          <p className="text-xs text-muted">
            {f.startDate && f.dueDate
              ? "Hạn từng việc chia theo số ngày của mẫu cho vừa khoảng này, sửa lại được sau khi tạo."
              : f.startDate
                ? `Để trống hạn thì app lấy theo mẫu: ${templateDays(template)} ngày, xong ngày ${fmtDate(addDays(f.startDate, templateDays(template)))}.`
                : "Nhập ngày bắt đầu để app tự chia hạn cho từng việc."}
          </p>
        )}
        <Field label="Người quản lý">
          <PersonPicker value={f.managerId} onChange={(v) => setF({ ...f, managerId: v })} />
        </Field>
        <Field label="Thư mục hồ sơ (Google Drive, OneDrive)">
          <input
            type="url"
            className={inputCls}
            value={f.link}
            onChange={(e) => setF({ ...f, link: e.target.value })}
            placeholder="https://"
          />
        </Field>
      </form>
    </Modal>
  );
}

/* ---------------- Chi tiết dự án ---------------- */

function ProjectDetail({ project, tasks, onBack }: { project: Project; tasks: Task[]; onBack: () => void }) {
  const today = todayISO();
  const st = projectStats(project, tasks, today);
  const [taskId, setTaskId] = useUrlState("viec");
  const [view, setView] = useUrlState("xem");
  const gantt = view === "gantt";
  const [editing, setEditing] = useState(false);
  const [addTo, setAddTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const openTask = tasks.find((t) => t.id === taskId);
  const allDone = st.total > 0 && st.done === st.total;

  async function run(fn: () => Promise<unknown>, msg?: string): Promise<boolean> {
    setBusy(true);
    try {
      await fn();
      if (msg) toast(msg);
      refresh(KEY, TASKS);
      return true;
    } catch (e) {
      toastError(e);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const patch = (body: Record<string, unknown>, msg?: string) =>
    run(() => api(`${KEY}/${project.id}`, { method: "PATCH", body }), msg);
  const setDone = (t: Task, done: boolean) =>
    run(
      () => api(`${TASKS}/${t.id}`, { method: "PATCH", body: { status: done ? "done" : "doing" } }),
      done ? "Đã hoàn thành bước này" : "Đã mở lại công việc",
    );

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-deep-3 hover:underline">
        <IconArrowLeft size={16} /> Tất cả dự án
      </button>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl leading-snug font-semibold tracking-tight sm:text-2xl">{project.name}</h2>
          <p className="mt-1 text-sm text-muted">
            {project.code}
            {project.client && `, ${project.client}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <select
            value={project.status}
            disabled={busy}
            onChange={(e) => patch({ status: e.target.value }, "Đã đổi trạng thái dự án")}
            className={cx(inputBase, "h-10 py-0 text-sm")}
            aria-label="Trạng thái dự án"
          >
            {Object.entries(PROJECT_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <Button onClick={() => setEditing(true)}>Sửa dự án</Button>
        </div>
      </header>

      <StageTrack st={st} />

      <section className="flex flex-col gap-3 rounded-xl bg-water px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
        <div className="min-w-0 flex-1">
          {st.next ? (
            <>
              <p className="text-[13px] text-deep-3">Bước tiếp theo</p>
              <button onClick={() => setTaskId(st.next!.id)} className="text-left font-semibold text-deep-2 hover:underline">
                {st.next.title}
              </button>
              <p className="text-[13px] text-ink-2">
                {PEOPLE[st.next.assigneeId].title} phụ trách
                {st.next.dueDate && `, ${dueInfo(st.next.dueDate, today).text.toLowerCase()}`}
              </p>
            </>
          ) : (
            <p className="font-semibold text-deep-2">
              {allDone
                ? project.status === "done"
                  ? "Dự án đã hoàn thành."
                  : "Mọi việc đã xong, có thể đóng dự án."
                : "Thêm công việc vào từng giai đoạn để bắt đầu theo dõi tiến độ."}
            </p>
          )}
        </div>
        {st.next ? (
          <Button
            variant="primary"
            disabled={busy}
            icon={<IconCheck size={17} />}
            onClick={() => setDone(st.next!, true)}
          >
            Hoàn thành bước này
          </Button>
        ) : (
          allDone &&
          project.status !== "done" && (
            <Button variant="primary" disabled={busy} onClick={() => patch({ status: "done" }, "Đã đóng dự án")}>
              Đóng dự án
            </Button>
          )
        )}
      </section>

      <div className="flex gap-1 border-b border-line" role="tablist" aria-label="Cách xem công việc">
        {[
          { on: !gantt, label: "Các bước", go: () => setView(null) },
          { on: gantt, label: "Biểu đồ Gantt", go: () => setView("gantt") },
        ].map((t) => (
          <button
            key={t.label}
            role="tab"
            aria-selected={t.on}
            onClick={t.go}
            className={cx(
              "-mb-px border-b-2 px-3 py-2 text-sm",
              t.on ? "border-deep font-semibold text-deep" : "border-transparent text-ink-2 hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {gantt && <Gantt project={project} st={st} today={today} onOpen={setTaskId} />}

      <div className={cx("grid grid-cols-1 items-start gap-6", !gantt && "lg:grid-cols-[minmax(0,1fr)_320px]")}>
        <div className={gantt ? "hidden" : "space-y-5"}>
          {st.stages.map((s) => (
            <section key={s.id}>
              <div className="mb-2 flex items-baseline gap-2">
                <h3 className="text-[15px] font-semibold">{s.name}</h3>
                <span className="text-[13px] text-muted">
                  {s.tasks.length
                    ? `${s.tasks.filter((t) => t.status === "done").length}/${s.tasks.length} việc xong`
                    : "Chưa có việc"}
                </span>
                <span className="flex-1" />
                <button onClick={() => setAddTo(s.id)} className="text-sm text-deep-3 hover:underline">
                  Thêm việc
                </button>
              </div>
              {s.tasks.length > 0 && (
                <ul className="divide-y divide-line-2 overflow-hidden rounded-xl border border-line bg-white">
                  {s.tasks.map((t) => (
                    <StepRow
                      key={t.id}
                      task={t}
                      today={today}
                      busy={busy}
                      onOpen={() => setTaskId(t.id)}
                      onToggle={(v) => setDone(t, v)}
                    />
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <aside className={gantt ? "grid grid-cols-1 items-start gap-6 md:grid-cols-2 xl:grid-cols-3" : "space-y-6"}>
          <Payments project={project} busy={busy} onSave={patch} />
          <ProjectCosts project={project} onSave={patch} />
          <section>
            <h3 className="mb-2 text-[15px] font-semibold">Thông tin</h3>
            <dl className="space-y-2.5 rounded-xl border border-line bg-white px-4 py-3.5 text-sm">
              <Info label="Quản lý">{PEOPLE[project.managerId].name}</Info>
              <Info label="Lĩnh vực">{project.category}</Info>
              <Info label="Bắt đầu">{fmtDate(project.startDate) || "Chưa đặt"}</Info>
              <Info label="Hạn">{fmtDate(project.dueDate) || "Chưa đặt"}</Info>
              <Info label="Hồ sơ">
                {project.link ? (
                  <a href={project.link} target="_blank" rel="noreferrer" className="text-deep-3 underline">
                    Mở thư mục
                  </a>
                ) : (
                  "Chưa gắn thư mục"
                )}
              </Info>
              {project.description && (
                <div className="border-t border-line-2 pt-2.5 whitespace-pre-wrap text-ink-2">{project.description}</div>
              )}
            </dl>
          </section>
          <ProjectCalcs projectId={project.id} />
        </aside>
      </div>

      {editing && <EditProject project={project} st={st} onClose={() => setEditing(false)} onDeleted={onBack} />}
      {addTo && (
        <CreateTask
          open
          onClose={() => setAddTo(null)}
          preset={{ projectId: project.id, stageId: addTo, category: project.category }}
        />
      )}
      {openTask && <TaskDetail key={openTask.id} task={openTask} onClose={() => setTaskId(null)} />}
    </div>
  );
}

/** Các bản tính thiết kế đã lưu vào dự án */
function ProjectCalcs({ projectId }: { projectId: string }) {
  const { data } = useSWR<Calc[]>("/api/calcs", fetcher);
  const list = (data ?? []).filter((c) => c.projectId === projectId);
  if (!list.length) return null;
  return (
    <section>
      <h3 className="mb-2 text-[15px] font-semibold">Bản tính</h3>
      <ul className="divide-y divide-line-2 overflow-hidden rounded-xl border border-line bg-white">
        {list.map((c) => (
          <li key={c.id}>
            <Link href={`/cong-cu?mo=${c.id}`} className="block px-4 py-3 hover:bg-water-2">
              <span className="block text-sm font-medium">{c.name}</span>
              <span className="text-xs text-muted">{CALC_KINDS[c.kind].name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-20 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 break-words">{children}</dd>
    </div>
  );
}

/* Các giai đoạn như chuỗi bể xử lý: bể nào làm đến đâu thì nước dâng đến đó */
function StageTrack({ st }: { st: ProjectStats }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4 sm:p-5" aria-label="Tiến độ theo giai đoạn">
      <div className="mb-4">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
          <h3 className="flex items-center gap-2.5 text-[15px] font-semibold">
            Tiến độ <ScheduleChip value={st.schedule} />
          </h3>
          <p className="text-sm text-muted">
            {st.done}/{st.total} việc xong
            {st.expected !== undefined && `, thời gian đã qua ${st.expected}%`}
            {st.overdue > 0 && <span className="text-rust">, {st.overdue} việc trễ</span>}
          </p>
        </div>
        <ProgressBar value={st.progress} expected={st.expected} />
      </div>
      <ol className="scroll-thin -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {st.stages.map((s) => {
          const current = st.next?.stageId === s.id;
          return (
            <li key={s.id} className="min-w-28 flex-1">
              <div
                className={cx(
                  "relative h-16 overflow-hidden rounded-t-md rounded-b-xl border bg-water-2",
                  current ? "border-deep-3" : "border-line",
                )}
              >
                <span
                  className="absolute inset-x-0 bottom-0 bg-[#c5e3a8] transition-[height] duration-500"
                  style={{ height: `${s.progress}%` }}
                  aria-hidden="true"
                />
                <span className="absolute inset-0 grid place-items-center text-[15px] font-semibold text-deep-2">
                  {s.progress}%
                </span>
              </div>
              <p className={cx("mt-1.5 text-[13px] leading-snug", current ? "font-semibold text-deep" : "text-ink-2")}>
                {s.name}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function StepRow({
  task,
  today,
  busy,
  onOpen,
  onToggle,
}: {
  task: Task;
  today: string;
  busy: boolean;
  onOpen: () => void;
  onToggle: (done: boolean) => void;
}) {
  const done = task.status === "done";
  const due = task.dueDate && !done ? dueInfo(task.dueDate, today) : null;
  return (
    <li className="flex items-center hover:bg-water-2">
      <button
        role="checkbox"
        aria-checked={done}
        aria-label={`Hoàn thành: ${task.title}`}
        disabled={busy}
        onClick={() => onToggle(!done)}
        className="grid size-11 shrink-0 place-items-center pl-1"
      >
        <span
          className={cx(
            "grid size-5 place-items-center rounded-full border",
            done ? "border-leaf bg-leaf text-white" : "border-muted/60 bg-white text-transparent hover:border-deep-3",
          )}
        >
          <IconCheck size={13} strokeWidth={3} />
        </span>
      </button>
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pr-4 text-left">
        <span className="min-w-0 flex-1">
          <span className={cx("block text-sm leading-snug font-medium", done && "text-muted line-through")}>
            {task.title}
          </span>
          {!done && (task.progress > 0 || !!task.checklist?.length) && (
            <span className="text-xs text-muted">
              Đang làm {task.progress}%
              {!!task.checklist?.length && `, xong ${task.checklist.filter((x) => x.done).length}/${task.checklist.length} việc nhỏ`}
            </span>
          )}
        </span>
        {due && (
          <Chip tone={due.tone === "over" ? "rust" : due.tone === "later" ? "neutral" : "amber"}>{due.text}</Chip>
        )}
        <Avatar person={PEOPLE[task.assigneeId]} size={24} />
      </button>
    </li>
  );
}

/* ---------------- Thanh toán ---------------- */

type PayDraft = { id?: string; label: string; amount: string; dueDate: string; paidAt?: string };

function Payments({
  project,
  busy,
  onSave,
}: {
  project: Project;
  busy: boolean;
  onSave: (body: Record<string, unknown>, msg?: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const today = todayISO();
  const { total, paid } = paymentTotals(project.payments);

  const togglePaid = (p: Payment) =>
    onSave(
      {
        payments: project.payments.map((x) => (x.id === p.id ? { ...x, paidAt: x.paidAt ? undefined : today } : x)),
      },
      p.paidAt ? `Đã bỏ ghi nhận thu ${p.label}` : `Đã ghi nhận thu ${p.label}`,
    );

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-[15px] font-semibold">Thanh toán</h3>
        <button onClick={() => setEditing(true)} className="text-sm text-deep-3 hover:underline">
          {project.payments.length ? "Sửa các đợt" : "Thêm đợt"}
        </button>
      </div>
      {project.payments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-3.5 text-sm text-muted">
          Chưa có đợt thanh toán. Thêm các đợt theo hợp đồng để app nhắc ngày thu tiền.
        </p>
      ) : (
        <div className="rounded-xl border border-line bg-white">
          {total > 0 && (
            <div className="border-b border-line-2 px-4 py-3">
              <p className="text-lg font-semibold">{fmtMoney(paid)}</p>
              <p className="text-[13px] text-muted">đã thu trên tổng {fmtMoney(total)}</p>
            </div>
          )}
          <ul className="divide-y divide-line-2">
            {project.payments.map((p) => {
              const late = !p.paidAt && p.dueDate && p.dueDate < today;
              return (
                <li key={p.id} className="flex items-center gap-2 px-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{p.label}</span>
                    <span className="block text-[13px] text-ink-2">{fmtMoney(p.amount)}</span>
                    <span className={cx("block text-xs", late ? "text-rust" : "text-muted")}>
                      {p.paidAt
                        ? `Đã thu ngày ${fmtDateShort(p.paidAt)}`
                        : p.dueDate
                          ? dueInfo(p.dueDate, today).text
                          : "Chưa đặt hạn"}
                    </span>
                  </span>
                  <Button size="sm" variant={p.paidAt ? "ghost" : "secondary"} disabled={busy} onClick={() => togglePaid(p)}>
                    {p.paidAt ? "Bỏ ghi nhận" : "Đã thu"}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {editing && <EditPayments payments={project.payments} onClose={() => setEditing(false)} onSave={onSave} />}
    </section>
  );
}

function EditPayments({
  payments,
  onClose,
  onSave,
}: {
  payments: Payment[];
  onClose: () => void;
  onSave: (body: Record<string, unknown>, msg?: string) => Promise<boolean>;
}) {
  const blank = (n: number): PayDraft => ({ label: `Đợt ${n}`, amount: "", dueDate: "" });
  const [list, setList] = useState<PayDraft[]>(() =>
    payments.length
      ? payments.map((p) => ({
          id: p.id,
          label: p.label,
          amount: p.amount === undefined ? "" : digits(String(p.amount)),
          dueDate: p.dueDate ?? "",
          paidAt: p.paidAt,
        }))
      : [blank(1)],
  );
  const set = (i: number, v: Partial<PayDraft>) => setList(list.map((x, j) => (j === i ? { ...x, ...v } : x)));

  return (
    <Modal
      open
      onClose={onClose}
      title="Các đợt thanh toán"
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button
            variant="primary"
            onClick={async () => {
              if (await onSave({ payments: list }, "Đã lưu các đợt thanh toán")) onClose();
            }}
          >
            Lưu
          </Button>
        </>
      }
    >
      <ul className="space-y-4">
        {list.map((p, i) => (
          <li key={p.id ?? `new-${i}`} className="grid grid-cols-[1fr_1fr_40px] items-end gap-3">
            <Field label="Tên đợt" className="col-span-2">
              <input className={inputCls} value={p.label} onChange={(e) => set(i, { label: e.target.value })} />
            </Field>
            <Button
              variant="quiet-danger"
              className="px-0"
              aria-label={`Bỏ ${p.label}`}
              onClick={() => setList(list.filter((_, j) => j !== i))}
            >
              <IconTrash size={17} />
            </Button>
            <Field label="Số tiền (đồng)">
              <input
                inputMode="numeric"
                className={inputCls}
                value={p.amount}
                onChange={(e) => set(i, { amount: digits(e.target.value) })}
              />
            </Field>
            <Field label="Hạn thu">
              <input
                type="date"
                className={inputCls}
                value={p.dueDate}
                onChange={(e) => set(i, { dueDate: e.target.value })}
              />
            </Field>
          </li>
        ))}
      </ul>
      <Button className="mt-4" icon={<IconPlus size={16} />} onClick={() => setList([...list, blank(list.length + 1)])}>
        Thêm đợt
      </Button>
    </Modal>
  );
}

/* ---------------- Sửa dự án ---------------- */

function EditProject({
  project,
  st,
  onClose,
  onDeleted,
}: {
  project: Project;
  st: ProjectStats;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const me = useMe();
  const [f, setF] = useState({
    name: project.name,
    client: project.client,
    category: project.category,
    startDate: project.startDate ?? "",
    dueDate: project.dueDate ?? "",
    managerId: project.managerId,
    link: project.link ?? "",
    description: project.description,
  });
  const [stages, setStages] = useState<(Omit<Stage, "id"> & { id?: string })[]>(project.stages);
  const [busy, setBusy] = useState(false);
  const count = (id?: string) => st.stages.find((s) => s.id === id)?.tasks.length ?? 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`${KEY}/${project.id}`, { method: "PATCH", body: { ...f, stages } });
      toast("Đã lưu dự án");
      refresh(KEY);
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (
      !confirm(
        `Xoá dự án "${project.name}"? Không khôi phục được. Việc chưa bắt đầu sẽ bị xoá theo, việc đã làm vẫn còn trong mục Giao việc.`,
      )
    )
      return;
    setBusy(true);
    try {
      await api(`${KEY}/${project.id}`, { method: "DELETE" });
      toast("Đã xoá dự án");
      onDeleted();
      refresh(KEY, TASKS);
    } catch (err) {
      toastError(err);
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Sửa dự án"
      footer={
        <>
          {project.creatorId === me.user.id && (
            <Button
              variant="quiet-danger"
              icon={<IconTrash size={16} />}
              onClick={remove}
              disabled={busy}
              className="mr-auto"
            >
              Xoá
            </Button>
          )}
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" type="submit" form="edit-project" busy={busy} disabled={!f.name.trim()}>
            Lưu
          </Button>
        </>
      }
    >
      <form id="edit-project" onSubmit={submit} className="space-y-4">
        <Field label="Tên dự án">
          <input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Khách hàng">
          <input className={inputCls} value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày bắt đầu">
            <input
              type="date"
              className={inputCls}
              value={f.startDate}
              onChange={(e) => setF({ ...f, startDate: e.target.value })}
            />
          </Field>
          <Field label="Hạn hoàn thành">
            <input
              type="date"
              className={inputCls}
              value={f.dueDate}
              onChange={(e) => setF({ ...f, dueDate: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Lĩnh vực">
          <select className={inputCls} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {TASK_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Người quản lý">
          <PersonPicker value={f.managerId} onChange={(v) => setF({ ...f, managerId: v })} />
        </Field>
        <Field label="Thư mục hồ sơ (Google Drive, OneDrive)">
          <input
            type="url"
            className={inputCls}
            value={f.link}
            onChange={(e) => setF({ ...f, link: e.target.value })}
            placeholder="https://"
          />
        </Field>
        <Field label="Ghi chú">
          <textarea
            rows={3}
            className={inputCls}
            value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })}
          />
        </Field>
        <fieldset>
          <legend className="mb-1 text-[13px] font-medium text-ink-2">Các giai đoạn</legend>
          <ul className="space-y-2">
            {stages.map((s, i) => (
              <li key={s.id ?? `new-${i}`} className="flex gap-2">
                <input
                  className={inputCls}
                  value={s.name}
                  aria-label={`Tên giai đoạn ${i + 1}`}
                  onChange={(e) => setStages(stages.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                />
                <Button
                  variant="quiet-danger"
                  className="w-10 shrink-0 px-0"
                  disabled={stages.length === 1 || count(s.id) > 0}
                  title={count(s.id) > 0 ? "Giai đoạn còn công việc nên chưa bỏ được" : "Bỏ giai đoạn"}
                  aria-label={`Bỏ giai đoạn ${s.name}`}
                  onClick={() => setStages(stages.filter((_, j) => j !== i))}
                >
                  <IconTrash size={17} />
                </Button>
              </li>
            ))}
          </ul>
          <Button size="sm" className="mt-2" icon={<IconPlus size={15} />} onClick={() => setStages([...stages, { name: "" }])} type="button">
            Thêm giai đoạn
          </Button>
        </fieldset>
      </form>
    </Modal>
  );
}
