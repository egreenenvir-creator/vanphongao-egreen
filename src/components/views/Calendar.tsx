"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { useMe } from "../AppShell";
import { api, fetcher, refresh, toast, toastError } from "../client";
import { useUrlState, useUrlUpdate } from "../hooks";
import { IconChevronLeft, IconChevronRight, IconClock, IconMapPin, IconPlus, IconTrash } from "../icons";
import { Avatar, Button, Empty, Field, Loading, Modal, cx, inputCls } from "../ui";
import {
  EVENT_COLORS,
  EVENT_TYPES,
  PEOPLE,
  USER_IDS,
  type Approval,
  type CalEvent,
  type OfficeDoc,
  type EventType,
  type Task,
  type UserId,
} from "@/lib/types";
import {
  WEEKDAYS_SHORT,
  addDays,
  diffDays,
  fmtDateShort,
  isISODate,
  longDate,
  monthLabel,
  todayISO,
  weekdayIndexMon,
  weekdayVN,
} from "@/lib/time";

const KEY = "/api/events";

interface DayItem {
  kind: "event" | "task" | "approval" | "document";
  id: string;
  title: string;
  color: string;
  start?: string;
  event?: CalEvent;
  link?: string;
  sub?: string;
}

export default function CalendarView() {
  const me = useMe();
  const today = todayISO();
  const { data: events } = useSWR<CalEvent[]>(KEY, fetcher, { refreshInterval: 30000 });
  const { data: tasks } = useSWR<Task[]>("/api/tasks", fetcher);
  const { data: documents } = useSWR<OfficeDoc[]>("/api/documents", fetcher);
  const { data: approvals } = useSWR<Approval[]>("/api/approvals", fetcher);
  const [dayParam, setDayParam] = useUrlState("ngay");
  const [monthParam, setMonthParam] = useUrlState("thang");
  const [createParam, setCreateParam] = useUrlState("tao");
  const updateUrl = useUrlUpdate();
  const [mineOnly, setMineOnly] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalEvent | null>(null);

  const selected = isISODate(dayParam) ? dayParam : today;
  const monthKey = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : selected.slice(0, 7);
  const cursor = { y: Number(monthKey.slice(0, 4)), m: Number(monthKey.slice(5, 7)) };
  const editing: CalEvent | "new" | null = editingEvent ?? (createParam !== null ? "new" : null);

  function setSelected(d: string) {
    setDayParam(d === today ? null : d);
  }
  function setEditing(v: CalEvent | "new" | null) {
    if (v === "new") setCreateParam("1");
    else if (v === null) {
      setEditingEvent(null);
      setCreateParam(null);
    } else setEditingEvent(v);
  }

  // Gom lịch, hạn công việc và hạn duyệt hồ sơ theo ngày
  const byDay = useMemo(() => {
    const map = new Map<string, DayItem[]>();
    const push = (d: string, it: DayItem) => map.set(d, [...(map.get(d) ?? []), it]);
    for (const e of events ?? []) {
      if (mineOnly && !e.participants.includes(me.user.id)) continue;
      push(e.date, { kind: "event", id: e.id, title: e.title, color: EVENT_COLORS[e.type], start: e.start, event: e });
    }
    for (const t of tasks ?? []) {
      if (!t.dueDate || t.status === "done") continue;
      if (mineOnly && t.assigneeId !== me.user.id) continue;
      push(t.dueDate, {
        kind: "task",
        id: t.id,
        title: t.title,
        color: "var(--color-rust)",
        link: `/cong-viec?mo=${t.id}`,
        sub: `Hạn công việc, ${PEOPLE[t.assigneeId].title}`,
      });
    }
    for (const a of approvals ?? []) {
      if (!a.dueDate || a.status !== "pending") continue;
      if (mineOnly && a.approverId !== me.user.id) continue;
      push(a.dueDate, {
        kind: "approval",
        id: a.id,
        title: `Duyệt ${a.code}: ${a.title}`,
        color: "var(--color-amber)",
        link: `/trinh-ky?mo=${a.id}`,
        sub: `Hạn duyệt, ${PEOPLE[a.approverId].title}`,
      });
    }
    for (const x of documents ?? []) {
      if (!x.expiresAt) continue;
      push(x.expiresAt, {
        kind: "document",
        id: x.id,
        title: x.title,
        color: "var(--color-amber)",
        link: `/tai-lieu?mo=${x.id}`,
        sub: "Giấy tờ hết hạn",
      });
    }
    for (const [d, list] of map) {
      map.set(
        d,
        list.sort((a, b) => (a.start ?? (a.kind === "event" ? "00" : "99")).localeCompare(b.start ?? (b.kind === "event" ? "00" : "99"))),
      );
    }
    return map;
  }, [events, tasks, approvals, documents, mineOnly, me.user.id]);

  const first = `${cursor.y}-${String(cursor.m).padStart(2, "0")}-01`;
  const offset = weekdayIndexMon(first);
  const gridStart = addDays(first, -offset);
  const daysInMonth = new Date(Date.UTC(cursor.y, cursor.m, 0)).getUTCDate();
  const weeks = Math.ceil((offset + daysInMonth) / 7);
  const visible = Array.from({ length: weeks * 7 }, (_, i) => addDays(gridStart, i));

  function shift(n: number) {
    let { y, m } = cursor;
    m += n;
    if (m < 1) {
      y -= 1;
      m = 12;
    } else if (m > 12) {
      y += 1;
      m = 1;
    }
    setMonthParam(`${y}-${String(m).padStart(2, "0")}`);
  }

  const dayItems = byDay.get(selected) ?? [];
  const upcoming = useMemo(() => {
    const out: { date: string; item: DayItem }[] = [];
    for (let i = 0; i <= 14; i++) {
      const d = addDays(today, i);
      for (const it of byDay.get(d) ?? []) out.push({ date: d, item: it });
    }
    return out;
  }, [byDay, today]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold">{monthLabel(cursor.y, cursor.m)}</h2>
          <label className="mr-2 flex items-center gap-2 text-sm text-ink-2">
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="accent-deep" />
            Chỉ lịch của tôi
          </label>
          <Button size="sm" onClick={() => shift(-1)} aria-label="Tháng trước">
            <IconChevronLeft size={16} />
          </Button>
          <Button
            size="sm"
            onClick={() => updateUrl({ thang: null, ngay: null })}
          >
            Hôm nay
          </Button>
          <Button size="sm" onClick={() => shift(1)} aria-label="Tháng sau">
            <IconChevronRight size={16} />
          </Button>
        </div>

        {!events ? (
          <Loading rows={6} />
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <div className="grid grid-cols-7 border-b border-line bg-water-2 text-center text-xs font-medium text-muted">
              {WEEKDAYS_SHORT.map((w) => (
                <div key={w} className="py-2">
                  {w}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {visible.map((d, i) => {
                const items = byDay.get(d) ?? [];
                const inMonth = d.slice(5, 7) === first.slice(5, 7);
                const isToday = d === today;
                const isSel = d === selected;
                return (
                  <button
                    key={d}
                    onClick={() => setSelected(d)}
                    onDoubleClick={() => updateUrl({ ngay: d === today ? null : d, tao: "1" })}
                    aria-label={`${longDate(d)}, ${items.length} mục`}
                    aria-pressed={isSel}
                    className={cx(
                      "flex min-h-16 flex-col items-stretch gap-0.5 border-line-2 p-1 text-left sm:min-h-24 sm:p-1.5",
                      i % 7 !== 6 && "border-r",
                      i < visible.length - 7 && "border-b",
                      isSel ? "bg-water-2 ring-2 ring-deep-3 ring-inset" : "hover:bg-water-2/60",
                    )}
                  >
                    <span
                      className={cx(
                        "grid size-6 place-items-center rounded-full text-[13px]",
                        isToday ? "bg-deep font-semibold text-white" : inMonth ? "text-ink" : "text-muted/50",
                      )}
                    >
                      {Number(d.slice(8))}
                    </span>
                    {/* Điện thoại: chấm màu */}
                    <span className="flex flex-wrap gap-0.5 px-0.5 sm:hidden">
                      {items.slice(0, 4).map((it) => (
                        <span key={it.kind + it.id} className="size-1.5 rounded-full" style={{ background: it.color }} />
                      ))}
                    </span>
                    {/* Máy tính: dòng chữ */}
                    <span className="hidden flex-col gap-0.5 sm:flex">
                      {items.slice(0, 3).map((it) => (
                        <span
                          key={it.kind + it.id}
                          className={cx(
                            "truncate rounded px-1 py-px text-[11px] leading-4",
                            it.kind === "event" ? "text-white" : "bg-transparent font-medium",
                          )}
                          style={it.kind === "event" ? { background: it.color } : { color: it.color }}
                        >
                          {it.kind === "event" ? `${it.start ? it.start + " " : ""}${it.title}` : `Hạn: ${it.title}`}
                        </span>
                      ))}
                      {items.length > 3 && <span className="px-1 text-[11px] text-muted">+{items.length - 3} mục</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {Object.entries(EVENT_TYPES).map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: EVENT_COLORS[k as EventType] }} />
              {v}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-rust" /> Hạn công việc
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-amber" /> Hạn duyệt hồ sơ
          </span>
        </div>
      </section>

      <aside className="space-y-6">
        <section>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold">{selected === today ? `Hôm nay, ${fmtDateShort(selected)}` : longDate(selected)}</h3>
            <Button size="sm" variant="primary" icon={<IconPlus size={15} />} onClick={() => setEditing("new")}>
              Thêm lịch
            </Button>
          </div>
          {dayItems.length === 0 ? (
            <Empty title="Ngày này chưa có lịch." text="Bấm Thêm lịch, hoặc bấm đúp vào một ngày trên lịch tháng." />
          ) : (
            <ul className="space-y-2">
              {dayItems.map((it) => (
                <DayRow key={it.kind + it.id} item={it} onEdit={(e) => setEditing(e)} />
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="mb-3 text-[15px] font-semibold">Nhắc hạn 14 ngày tới</h3>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted">Không có lịch hay hạn chót nào.</p>
          ) : (
            <ul className="space-y-1.5">
              {upcoming.map(({ date, item }) => {
                const n = diffDays(today, date);
                return (
                  <li key={item.kind + item.id + date}>
                    <button
                      onClick={() => updateUrl({ thang: null, ngay: date === today ? null : date })}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-water-2"
                    >
                      <span className="size-2 shrink-0 rounded-full" style={{ background: item.color }} />
                      <span className="min-w-0 flex-1 truncate text-sm">{item.title}</span>
                      <span className={cx("shrink-0 text-xs", n <= 1 ? "font-semibold text-rust" : "text-muted")}>
                        {n === 0 ? "hôm nay" : n === 1 ? "ngày mai" : `${weekdayVN(date).replace("Thứ ", "T.")} ${fmtDateShort(date)}`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </aside>

      {editing && (
        <EventForm
          key={editing === "new" ? `new-${selected}` : editing.id}
          event={editing === "new" ? null : editing}
          date={selected}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function DayRow({ item, onEdit }: { item: DayItem; onEdit: (e: CalEvent) => void }) {
  const body = (
    <>
      <span className="w-1 self-stretch rounded-full" style={{ background: item.color }} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{item.title}</span>
        {item.event ? (
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
            <span>{EVENT_TYPES[item.event.type]}</span>
            {item.event.start && (
              <span className="inline-flex items-center gap-1">
                <IconClock size={12} />
                {item.event.start}
                {item.event.end ? `–${item.event.end}` : ""}
              </span>
            )}
            {item.event.location && (
              <span className="inline-flex items-center gap-1">
                <IconMapPin size={12} />
                {item.event.location}
              </span>
            )}
          </span>
        ) : (
          <span className="text-xs text-muted">{item.sub}</span>
        )}
      </span>
      {item.event && (
        <span className="flex -space-x-1.5">
          {item.event.participants.map((p) => (
            <Avatar key={p} person={PEOPLE[p]} size={22} ring />
          ))}
        </span>
      )}
    </>
  );
  const cls = "flex w-full items-center gap-3 rounded-lg border border-line bg-white px-3 py-2.5 text-left hover:border-deep-3/40";
  return (
    <li>
      {item.event ? (
        <button className={cls} onClick={() => onEdit(item.event!)}>
          {body}
        </button>
      ) : (
        <Link href={item.link!} className={cls}>
          {body}
        </Link>
      )}
    </li>
  );
}

function EventForm({ event, date, onClose }: { event: CalEvent | null; date: string; onClose: () => void }) {
  const me = useMe();
  const [f, setF] = useState({
    title: event?.title ?? "",
    type: (event?.type ?? "hop") as EventType,
    date: event?.date ?? date,
    start: event?.start ?? "",
    end: event?.end ?? "",
    location: event?.location ?? "",
    participants: event?.participants ?? (USER_IDS as UserId[]),
    note: event?.note ?? "",
  });
  const [busy, setBusy] = useState(false);

  function toggle(id: UserId) {
    const has = f.participants.includes(id);
    const next = has ? f.participants.filter((p) => p !== id) : [...f.participants, id];
    setF({ ...f, participants: next.length ? next : [me.user.id] });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (event) await api(`/api/events/${event.id}`, { method: "PATCH", body: f });
      else await api(KEY, { method: "POST", body: f });
      toast(event ? "Đã lưu lịch" : "Đã thêm lịch");
      refresh(KEY);
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!event || !confirm(`Huỷ lịch "${event.title}"?`)) return;
    try {
      await api(`/api/events/${event.id}`, { method: "DELETE" });
      toast("Đã huỷ lịch");
      refresh(KEY);
      onClose();
    } catch (err) {
      toastError(err);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={event ? "Sửa lịch" : "Thêm lịch"}
      footer={
        <>
          {event && (
            <Button variant="quiet-danger" icon={<IconTrash size={16} />} onClick={remove} className="mr-auto">
              Huỷ lịch
            </Button>
          )}
          <Button onClick={onClose}>Đóng</Button>
          <Button variant="primary" type="submit" form="event-form" busy={busy} disabled={!f.title.trim() || !f.date}>
            {event ? "Lưu lịch" : "Thêm lịch"}
          </Button>
        </>
      }
    >
      <form id="event-form" onSubmit={submit} className="space-y-4">
        <Field label="Tiêu đề">
          <input
            autoFocus
            className={inputCls}
            value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })}
            placeholder="Ví dụ: Khảo sát HTXLNT nhà máy A"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Loại">
            <select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as EventType })}>
              {Object.entries(EVENT_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Ngày" hint={isISODate(f.date) ? longDate(f.date) : undefined}>
            <input type="date" className={inputCls} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bắt đầu" hint="Để trống nếu cả ngày">
            <input type="time" className={inputCls} value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
          </Field>
          <Field label="Kết thúc">
            <input
              type="time"
              className={inputCls}
              value={f.end}
              disabled={!f.start}
              onChange={(e) => setF({ ...f, end: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Địa điểm">
          <input className={inputCls} value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
        </Field>
        <fieldset>
          <legend className="mb-1 text-[13px] font-medium text-ink-2">Người tham gia</legend>
          <div className="flex gap-2">
            {USER_IDS.map((id) => (
              <label
                key={id}
                className={cx(
                  "flex flex-1 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-sm",
                  f.participants.includes(id) ? "border-deep bg-water-2" : "border-line",
                )}
              >
                <input
                  type="checkbox"
                  checked={f.participants.includes(id)}
                  onChange={() => toggle(id)}
                  className="accent-deep"
                />
                <Avatar person={PEOPLE[id]} size={22} />
                {PEOPLE[id].title}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Ghi chú">
          <textarea rows={3} className={inputCls} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
      </form>
    </Modal>
  );
}
