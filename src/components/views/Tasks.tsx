"use client";

import { useMemo, useState } from "react";
import useSWR, { mutate as globalMutate } from "swr";
import { useMe } from "../AppShell";
import { api, fetcher, refresh, toast, toastError } from "../client";
import { useLocalState, useUrlState } from "../hooks";
import { IconCheck, IconColumns, IconList, IconPlus, IconSend, IconTrash, IconX } from "../icons";
import {
  Avatar,
  Button,
  Chip,
  Drawer,
  Empty,
  Field,
  Loading,
  Modal,
  PersonPicker,
  cx,
  inputBase,
  inputCls,
} from "../ui";
import {
  PEOPLE,
  PRIORITY,
  PRIORITY_ORDER,
  TASK_CATEGORIES,
  TASK_STATUS,
  TASK_STATUS_ORDER,
  otherOf,
  type Priority,
  type Project,
  type SubTask,
  type Task,
  type TaskStatus,
  type UserId,
} from "@/lib/types";
import { dueInfo, fmtDate, longDate, relativeTime, todayISO } from "@/lib/time";

const KEY = "/api/tasks";

const PRIORITY_BAR: Record<Priority, string> = {
  urgent: "var(--color-rust)",
  high: "var(--color-amber)",
  normal: "transparent",
  low: "transparent",
};

export default function TasksView() {
  const me = useMe();
  const { data: tasks } = useSWR<Task[]>(KEY, fetcher, { refreshInterval: 20000 });
  const [mode, setMode] = useLocalState<"board" | "list">(
    "vpa:tasks:mode",
    typeof window !== "undefined" && window.innerWidth < 640 ? "list" : "board",
  );
  const [who, setWho] = useState<"all" | UserId>("all");
  const [cat, setCat] = useState("");
  const [proj, setProj] = useState("");
  const { data: projects } = useSWR<Project[]>("/api/projects", fetcher);
  const projName = (id?: string) => projects?.find((p) => p.id === id)?.name;
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useUrlState("mo");
  const [createParam, setCreateParam] = useUrlState("tao");
  const creating = createParam !== null;
  const setCreating = (v: boolean) => setCreateParam(v ? "1" : null);
  const today = todayISO();

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (tasks ?? []).filter(
      (t) =>
        (who === "all" || t.assigneeId === who) &&
        (!cat || t.category === cat) &&
        (!proj || t.projectId === proj) &&
        (!term || t.title.toLowerCase().includes(term) || t.description.toLowerCase().includes(term)),
    );
  }, [tasks, who, cat, proj, q]);

  const open = tasks?.find((t) => t.id === openId) ?? null;

  async function moveTo(task: Task, status: TaskStatus) {
    if (task.status === status) return;
    const optimistic = (tasks ?? []).map((t) => (t.id === task.id ? { ...t, status } : t));
    await globalMutate(
      KEY,
      async () => {
        await api(`/api/tasks/${task.id}`, { method: "PATCH", body: { status } });
        return undefined;
      },
      { optimisticData: optimistic, populateCache: false, revalidate: true, rollbackOnError: true },
    ).catch(toastError);
    refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <Segmented
            value={who}
            onChange={setWho}
            options={[
              { value: "all", label: "Tất cả" },
              { value: me.user.id, label: "Của tôi" },
              { value: me.other.id, label: `Của ${me.other.short}` },
            ]}
          />
          <select
            value={cat}
            onChange={(e) => setCat(e.target.value)}
            className={cx(inputBase, "h-9 py-0 text-sm")}
            aria-label="Lọc theo lĩnh vực"
          >
            <option value="">Mọi lĩnh vực</option>
            {TASK_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          {(projects?.length ?? 0) > 0 && (
            <select
              value={proj}
              onChange={(e) => setProj(e.target.value)}
              className={cx(inputBase, "h-9 max-w-full py-0 text-sm sm:max-w-48")}
              aria-label="Lọc theo dự án"
            >
              <option value="">Mọi dự án</option>
              {projects!.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm việc…"
            className={cx(inputBase, "h-9 w-full py-0 text-sm sm:w-44")}
            aria-label="Tìm công việc"
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-line bg-white p-0.5">
            <button
              onClick={() => setMode("board")}
              aria-pressed={mode === "board"}
              className={cx("rounded-md p-1.5", mode === "board" ? "bg-water text-deep" : "text-muted")}
              title="Xem dạng bảng"
            >
              <IconColumns size={17} />
            </button>
            <button
              onClick={() => setMode("list")}
              aria-pressed={mode === "list"}
              className={cx("rounded-md p-1.5", mode === "list" ? "bg-water text-deep" : "text-muted")}
              title="Xem dạng danh sách"
            >
              <IconList size={17} />
            </button>
          </div>
          <Button variant="primary" icon={<IconPlus size={17} />} onClick={() => setCreating(true)}>
            Giao việc
          </Button>
        </div>
      </div>

      {!tasks ? (
        <Loading rows={4} />
      ) : tasks.length === 0 ? (
        <Empty
          title="Chưa có công việc nào."
          text={`Giao việc cho ${me.other.title} hoặc tạo việc cho chính mình, kèm hạn chót và mức ưu tiên.`}
          action={
            <Button variant="primary" icon={<IconPlus size={17} />} onClick={() => setCreating(true)}>
              Giao việc đầu tiên
            </Button>
          }
        />
      ) : mode === "board" ? (
        <Board tasks={filtered} projName={projName} today={today} onOpen={setOpenId} onMove={moveTo} />
      ) : (
        <ListView tasks={filtered} projName={projName} today={today} onOpen={setOpenId} />
      )}

      <CreateTask open={creating} onClose={() => setCreating(false)} />
      {open && <TaskDetail key={open.id} task={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="flex rounded-lg border border-line bg-white p-0.5" role="group">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cx(
            "rounded-md px-3 py-1.5 text-sm",
            value === o.value ? "bg-water font-medium text-deep" : "text-ink-2 hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Bảng Kanban ---------------- */

type ProjName = (id?: string) => string | undefined;

function Board({
  tasks,
  projName,
  today,
  onOpen,
  onMove,
}: {
  tasks: Task[];
  projName: ProjName;
  today: string;
  onOpen: (id: string) => void;
  onMove: (t: Task, s: TaskStatus) => void;
}) {
  const [over, setOver] = useState<TaskStatus | null>(null);
  const byStatus = (s: TaskStatus) =>
    tasks
      .filter((t) => t.status === s)
      .sort((a, b) =>
        s === "done"
          ? (b.completedAt ?? "").localeCompare(a.completedAt ?? "")
          : PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority) ||
            (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"),
      );

  return (
    <div className="scroll-thin -mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
      <div className="grid min-w-[880px] grid-cols-4 gap-3">
        {TASK_STATUS_ORDER.map((s) => {
          const list = byStatus(s);
          const shown = s === "done" ? list.slice(0, 12) : list;
          return (
            <div
              key={s}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(s);
              }}
              onDragLeave={() => setOver((o) => (o === s ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = e.dataTransfer.getData("text/plain");
                const t = tasks.find((x) => x.id === id);
                if (t) onMove(t, s);
              }}
              className={cx(
                "flex min-h-48 flex-col rounded-xl border p-2 transition-colors",
                over === s ? "border-deep-3 bg-water-2" : "border-line-2 bg-line-2/50",
              )}
            >
              <div className="flex items-center justify-between px-1.5 pt-1 pb-2">
                <span className="text-sm font-semibold text-ink-2">{TASK_STATUS[s]}</span>
                <span className="text-xs text-muted">{list.length}</span>
              </div>
              <div className="flex flex-col gap-2">
                {shown.map((t) => (
                  <TaskCard key={t.id} task={t} sub={projName(t.projectId) ?? t.category} today={today} onOpen={onOpen} />
                ))}
                {s === "done" && list.length > shown.length && (
                  <p className="px-1.5 text-xs text-muted">Và {list.length - shown.length} việc đã xong trước đó.</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TaskCard({ task, sub, today, onOpen }: { task: Task; sub: string; today: string; onOpen: (id: string) => void }) {
  const due = task.dueDate && task.status !== "done" ? dueInfo(task.dueDate, today) : null;
  return (
    <button
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", task.id)}
      onClick={() => onOpen(task.id)}
      className="relative w-full overflow-hidden rounded-lg border border-line bg-white p-3 text-left hover:border-deep-3/40"
    >
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: PRIORITY_BAR[task.priority] }} />
      <span className={cx("block text-sm font-medium leading-snug", task.status === "done" && "text-muted line-through")}>
        {task.title}
      </span>
      <span className="mt-1 block truncate text-xs text-muted">{sub}</span>
      <span className="mt-2.5 flex items-center gap-2">
        <Avatar person={PEOPLE[task.assigneeId]} size={22} />
        {due && (
          <Chip tone={due.tone === "over" ? "rust" : due.tone === "later" ? "neutral" : "amber"}>{due.text}</Chip>
        )}
        <span className="flex-1" />
        {!!task.checklist?.length && (
          <span className="flex items-center gap-1 text-xs text-muted" title="Việc nhỏ đã xong">
            <IconCheck size={13} strokeWidth={2.4} />
            {task.checklist.filter((x) => x.done).length}/{task.checklist.length}
          </span>
        )}
        {task.comments.length > 0 && <span className="text-xs text-muted">{task.comments.length} trao đổi</span>}
      </span>
      {task.status !== "done" && task.progress > 0 && (
        <span className="absolute right-0 bottom-0 left-0 h-[3px] bg-line-2">
          <span className="bar-fill block h-full bg-sprout" style={{ width: `${task.progress}%` }} />
        </span>
      )}
    </button>
  );
}

/* ---------------- Danh sách ---------------- */

function ListView({ tasks, projName, today, onOpen }: { tasks: Task[]; projName: ProjName; today: string; onOpen: (id: string) => void }) {
  const sorted = [...tasks].sort(
    (a, b) =>
      Number(a.status === "done") - Number(b.status === "done") ||
      (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"),
  );
  if (sorted.length === 0) return <Empty title="Không có việc nào khớp bộ lọc." />;
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white">
      <table className="w-full text-sm">
        <thead className="hidden bg-water-2 text-left text-xs text-muted sm:table-header-group">
          <tr>
            <th className="px-4 py-2 font-medium">Công việc</th>
            <th className="px-3 py-2 font-medium">Phụ trách</th>
            <th className="px-3 py-2 font-medium">Trạng thái</th>
            <th className="px-3 py-2 font-medium">Hạn</th>
            <th className="px-4 py-2 text-right font-medium">Tiến độ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-2">
          {sorted.map((t) => {
            const due = t.dueDate && t.status !== "done" ? dueInfo(t.dueDate, today) : null;
            return (
              <tr key={t.id} onClick={() => onOpen(t.id)} className="cursor-pointer hover:bg-water-2">
                <td className="px-4 py-2.5">
                  <span className={cx("font-medium", t.status === "done" && "text-muted line-through")}>{t.title}</span>
                  <span className="block text-xs text-muted">{projName(t.projectId) ?? t.category}</span>
                </td>
                <td className="hidden px-3 py-2.5 sm:table-cell">
                  <Avatar person={PEOPLE[t.assigneeId]} size={24} />
                </td>
                <td className="hidden px-3 py-2.5 sm:table-cell">{TASK_STATUS[t.status]}</td>
                <td className="px-3 py-2.5">
                  {due ? (
                    <Chip tone={due.tone === "over" ? "rust" : due.tone === "later" ? "neutral" : "amber"}>
                      {due.text}
                    </Chip>
                  ) : (
                    <span className="text-xs text-muted">{t.dueDate ? fmtDate(t.dueDate) : ""}</span>
                  )}
                </td>
                <td className="hidden px-4 py-2.5 text-right text-muted sm:table-cell">{t.progress}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------- Tạo việc ---------------- */

export function CreateTask({
  open,
  onClose,
  preset,
}: {
  open: boolean;
  onClose: () => void;
  preset?: { projectId: string; stageId: string; category: string };
}) {
  const me = useMe();
  const empty = {
    title: "",
    description: "",
    assigneeId: otherOf(me.user.id) as UserId,
    startDate: "",
    dueDate: "",
    checklist: "",
    priority: "normal" as Priority,
    category: preset?.category ?? (TASK_CATEGORIES[0] as string),
    projectId: preset?.projectId ?? "",
    stageId: preset?.stageId ?? "",
  };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(KEY, { method: "POST", body: { ...f, checklist: f.checklist.split("\n").map((title) => ({ title })) } });
      toast(f.assigneeId === me.user.id ? "Đã tạo việc" : `Đã giao việc cho ${PEOPLE[f.assigneeId].title}`);
      refresh(KEY);
      setF(empty);
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Giao việc"
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" type="submit" form="create-task" busy={busy} disabled={!f.title.trim()}>
            {f.assigneeId === me.user.id ? "Tạo việc" : "Giao việc"}
          </Button>
        </>
      }
    >
      <form id="create-task" onSubmit={submit} className="space-y-4">
        <Field label="Tên công việc">
          <input
            autoFocus
            className={inputCls}
            value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })}
            placeholder="Ví dụ: Hoàn thiện hồ sơ GPMT cho khách hàng X"
          />
        </Field>
        <Field label="Người thực hiện">
          <PersonPicker value={f.assigneeId} onChange={(v) => setF({ ...f, assigneeId: v })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày bắt đầu">
            <input
              type="date"
              max={f.dueDate || undefined}
              className={inputCls}
              value={f.startDate}
              onChange={(e) => setF({ ...f, startDate: e.target.value })}
            />
          </Field>
          <Field label="Hạn hoàn thành" hint={f.dueDate ? longDate(f.dueDate) : undefined}>
            <input
              type="date"
              className={inputCls}
              value={f.dueDate}
              onChange={(e) => setF({ ...f, dueDate: e.target.value })}
            />
          </Field>
          <Field label="Mức ưu tiên">
            <select
              className={inputCls}
              value={f.priority}
              onChange={(e) => setF({ ...f, priority: e.target.value as Priority })}
            >
              {PRIORITY_ORDER.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY[p]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Lĩnh vực">
            <select className={inputCls} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              {TASK_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
        </div>
        <PlacementFields value={f} onChange={(p) => setF({ ...f, ...p })} />
        <Field label="Mô tả, yêu cầu" hint="Ghi rõ kết quả cần có, tài liệu liên quan, người liên hệ.">
          <textarea
            rows={4}
            className={inputCls}
            value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })}
          />
        </Field>
        <Field label="Việc nhỏ" hint="Mỗi dòng một việc. Tích xong mục nào thì tiến độ tự tăng mục đó.">
          <textarea
            rows={3}
            className={inputCls}
            value={f.checklist}
            onChange={(e) => setF({ ...f, checklist: e.target.value })}
            placeholder={"Lấy số liệu đầu vào\nLập bản nháp\nGửi khách góp ý"}
          />
        </Field>
      </form>
    </Modal>
  );
}

/* ---------------- Chi tiết công việc ---------------- */

/** Chọn dự án và giai đoạn cho công việc */
function PlacementFields({
  value,
  onChange,
}: {
  value: { projectId: string; stageId: string };
  onChange: (v: { projectId: string; stageId: string }) => void;
}) {
  const { data: projects } = useSWR<Project[]>("/api/projects", fetcher);
  const list = (projects ?? []).filter((p) => p.status !== "done" || p.id === value.projectId);
  const current = list.find((p) => p.id === value.projectId);
  if (list.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label="Dự án">
        <select
          className={inputCls}
          value={value.projectId}
          onChange={(e) => {
            const p = list.find((x) => x.id === e.target.value);
            onChange({ projectId: p?.id ?? "", stageId: p?.stages[0]?.id ?? "" });
          }}
        >
          <option value="">Không thuộc dự án</option>
          {list.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      {current && (
        <Field label="Giai đoạn">
          <select
            className={inputCls}
            value={value.stageId}
            onChange={(e) => onChange({ projectId: current.id, stageId: e.target.value })}
          >
            {current.stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      )}
    </div>
  );
}

export function TaskDetail({ task, onClose }: { task: Task; onClose: () => void }) {
  const me = useMe();
  const [f, setF] = useState({
    title: task.title,
    description: task.description,
    assigneeId: task.assigneeId,
    startDate: task.startDate ?? "",
    dueDate: task.dueDate ?? "",
    priority: task.priority,
    category: task.category,
    projectId: task.projectId ?? "",
    stageId: task.stageId ?? "",
  });
  const [progress, setProgress] = useState(task.progress);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const today = todayISO();
  const dirty =
    f.title !== task.title ||
    f.description !== task.description ||
    f.assigneeId !== task.assigneeId ||
    f.startDate !== (task.startDate ?? "") ||
    f.dueDate !== (task.dueDate ?? "") ||
    f.priority !== task.priority ||
    f.category !== task.category ||
    f.projectId !== (task.projectId ?? "") ||
    f.stageId !== (task.stageId ?? "");

  async function patch(body: Record<string, unknown>, msg?: string) {
    setBusy(true);
    try {
      await api(`/api/tasks/${task.id}`, { method: "PATCH", body });
      if (msg) toast(msg);
      refresh(KEY);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  async function sendComment(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    setBusy(true);
    try {
      await api(`/api/tasks/${task.id}/comments`, { method: "POST", body: { text: comment } });
      setComment("");
      refresh(KEY);
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Xoá công việc "${task.title}"? Không khôi phục được.`)) return;
    try {
      await api(`/api/tasks/${task.id}`, { method: "DELETE" });
      toast("Đã xoá công việc");
      refresh(KEY);
      onClose();
    } catch (e) {
      toastError(e);
    }
  }

  const due = task.dueDate && task.status !== "done" ? dueInfo(task.dueDate, today) : null;

  return (
    <Drawer
      open
      onClose={onClose}
      title={
        <div>
          <p className="text-xs text-muted">
            {PEOPLE[task.creatorId].title} tạo {relativeTime(task.createdAt)}
          </p>
          <input
            value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })}
            className="mt-0.5 w-full rounded-md border border-transparent bg-transparent px-1 -mx-1 text-lg font-semibold hover:border-line focus:border-deep-3 focus:outline-none"
            aria-label="Tên công việc"
          />
          {due && (
            <Chip tone={due.tone === "over" ? "rust" : due.tone === "later" ? "neutral" : "amber"} className="mt-1">
              {due.text}
            </Chip>
          )}
        </div>
      }
      footer={
        <>
          {task.creatorId === me.user.id && (
            <Button variant="quiet-danger" icon={<IconTrash size={16} />} onClick={remove} className="mr-auto">
              Xoá
            </Button>
          )}
          <Button
            variant="primary"
            disabled={!dirty || busy || !f.title.trim()}
            onClick={() => patch(f, "Đã lưu thay đổi")}
          >
            Lưu thay đổi
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <p className="mb-1.5 text-[13px] font-medium text-ink-2">Trạng thái</p>
          <div className="grid grid-cols-4 gap-1 rounded-lg border border-line bg-white p-0.5">
            {TASK_STATUS_ORDER.map((s) => (
              <button
                key={s}
                disabled={busy}
                onClick={() => patch({ status: s }, `Đã chuyển sang ${TASK_STATUS[s].toLowerCase()}`)}
                aria-pressed={task.status === s}
                className={cx(
                  "rounded-md px-1 py-1.5 text-[13px]",
                  task.status === s ? "bg-deep font-medium text-white" : "text-ink-2 hover:bg-water-2",
                )}
              >
                {TASK_STATUS[s]}
              </button>
            ))}
          </div>
        </div>

        <Checklist task={task} />

        {!task.checklist?.length && (
          <div>
            <div className="mb-1.5 flex justify-between text-[13px]">
              <span className="font-medium text-ink-2">Tiến độ</span>
              <span className="text-muted">{progress}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={progress}
              onChange={(e) => setProgress(Number(e.target.value))}
              onMouseUp={() => progress !== task.progress && patch({ progress })}
              onTouchEnd={() => progress !== task.progress && patch({ progress })}
              onKeyUp={() => progress !== task.progress && patch({ progress })}
              className="w-full accent-deep"
              aria-label="Tiến độ"
            />
          </div>
        )}

        <Field label="Người thực hiện">
          <PersonPicker value={f.assigneeId} onChange={(v) => setF({ ...f, assigneeId: v })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày bắt đầu">
            <input
              type="date"
              max={f.dueDate || undefined}
              className={inputCls}
              value={f.startDate}
              onChange={(e) => setF({ ...f, startDate: e.target.value })}
            />
          </Field>
          <Field label="Hạn hoàn thành" hint={f.dueDate ? longDate(f.dueDate) : undefined}>
            <input
              type="date"
              className={inputCls}
              value={f.dueDate}
              onChange={(e) => setF({ ...f, dueDate: e.target.value })}
            />
          </Field>
          <Field label="Mức ưu tiên">
            <select
              className={inputCls}
              value={f.priority}
              onChange={(e) => setF({ ...f, priority: e.target.value as Priority })}
            >
              {PRIORITY_ORDER.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY[p]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Lĩnh vực">
            <select className={inputCls} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              {TASK_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
        </div>
        <PlacementFields value={f} onChange={(p) => setF({ ...f, ...p })} />
        <Field label="Mô tả, yêu cầu">
          <textarea
            rows={5}
            className={inputCls}
            value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })}
          />
        </Field>

        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-2">Trao đổi về việc này</p>
          {task.comments.length === 0 && <p className="mb-2 text-sm text-muted">Chưa có trao đổi.</p>}
          <ul className="space-y-3">
            {task.comments.map((c) => (
              <li key={c.id} className="flex gap-2.5">
                <Avatar person={PEOPLE[c.authorId]} size={26} />
                <div className="min-w-0 flex-1 rounded-lg bg-line-2/60 px-3 py-2">
                  <p className="text-xs text-muted">
                    {PEOPLE[c.authorId].title}, {relativeTime(c.createdAt)}
                  </p>
                  <p className="text-sm whitespace-pre-wrap">{c.text}</p>
                </div>
              </li>
            ))}
          </ul>
          <form onSubmit={sendComment} className="mt-3 flex gap-2">
            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Viết trao đổi, báo cáo tiến độ…"
              className={inputCls}
            />
            <Button type="submit" variant="primary" disabled={busy || !comment.trim()} aria-label="Gửi trao đổi">
              <IconSend size={16} />
            </Button>
          </form>
        </div>
      </div>
    </Drawer>
  );
}

/** Việc nhỏ trong công việc; tích xong mục nào thì máy chủ tính lại tiến độ */
function Checklist({ task }: { task: Task }) {
  const [pending, setPending] = useState<SubTask[] | null>(null);
  const [title, setTitle] = useState("");
  const list = pending ?? task.checklist ?? [];
  const locked = pending !== null || task.status === "done";
  const n = list.filter((x) => x.done).length;

  async function save(next: (Omit<SubTask, "id"> & { id?: string })[]) {
    setPending(next.map((x, i) => ({ ...x, id: x.id ?? `moi-${i}` })));
    try {
      await api(`/api/tasks/${task.id}`, { method: "PATCH", body: { checklist: next } });
      await globalMutate(KEY);
      refresh();
      return true;
    } catch (e) {
      toastError(e);
      return false;
    } finally {
      setPending(null);
    }
  }

  return (
    <section aria-label="Việc nhỏ">
      <div className="mb-1.5 flex justify-between text-[13px]">
        <span className="font-medium text-ink-2">Việc nhỏ</span>
        {list.length > 0 && (
          <span className="text-muted">
            xong {n}/{list.length}, tiến độ {task.progress}%
          </span>
        )}
      </div>
      {list.length > 0 && (
        <>
          <span className="mb-2 block h-2 overflow-hidden rounded-full bg-line-2">
            <span className="bar-fill block h-full rounded-full bg-sprout" style={{ width: `${(n / list.length) * 100}%` }} />
          </span>
          <ul className="mb-2 divide-y divide-line-2 rounded-xl border border-line">
            {list.map((x) => (
              <li key={x.id} className="flex items-center">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={x.done}
                  disabled={locked}
                  onClick={() => save(list.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)))}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 py-2 pl-3 text-left text-sm"
                >
                  <span
                    className={cx(
                      "grid size-5 shrink-0 place-items-center rounded-md border",
                      x.done ? "border-leaf bg-leaf text-white" : "border-muted/60 bg-white text-transparent",
                    )}
                  >
                    <IconCheck size={13} strokeWidth={3} />
                  </span>
                  <span className={cx("min-w-0 break-words", x.done && "text-muted line-through")}>{x.title}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Bỏ việc nhỏ ${x.title}`}
                  disabled={locked}
                  onClick={() => save(list.filter((y) => y.id !== x.id))}
                  className="grid size-11 shrink-0 place-items-center text-muted hover:text-rust"
                >
                  <IconX size={15} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {task.status !== "done" && (
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (title.trim() && (await save([...list, { title, done: false }]))) setTitle("");
          }}
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder={list.length ? "Thêm việc nhỏ" : "Chia việc này thành các việc nhỏ"}
            aria-label="Tên việc nhỏ"
            className={inputCls}
          />
          <Button type="submit" disabled={locked || !title.trim()} icon={<IconPlus size={16} />}>
            Thêm
          </Button>
        </form>
      )}
    </section>
  );
}
