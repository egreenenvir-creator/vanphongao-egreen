"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cx } from "../ui";
import { taskSpans, type ProjectStats } from "@/lib/projects";
import { PEOPLE, type Project, type Task } from "@/lib/types";
import { addDays, diffDays, fmtDate, fmtDateShort, weekdayIndexMon } from "@/lib/time";

/* Biểu đồ Gantt của một dự án: mỗi việc là một thanh từ ngày bắt đầu đến hạn,
   phần tô đậm là phần đã làm, viền đỏ là việc trễ. */

type Scale = "day" | "week" | "month";
const SCALES: { value: Scale; label: string; px: number }[] = [
  { value: "day", label: "Ngày", px: 30 },
  { value: "week", label: "Tuần", px: 13 },
  { value: "month", label: "Tháng", px: 5.5 },
];

const NAME = "sticky left-0 z-10 w-[var(--name)] shrink-0 border-r border-line bg-white px-3 sm:px-4";

export default function Gantt({
  project,
  st,
  today,
  onOpen,
}: {
  project: Project;
  st: ProjectStats;
  today: string;
  onOpen: (id: string) => void;
}) {
  const spans = useMemo(() => taskSpans(project, st), [project, st]);
  const payments = project.payments.filter((p) => p.dueDate);
  const dates = [
    today,
    ...[project.startDate, project.dueDate].filter((d): d is string => !!d),
    ...payments.map((p) => p.dueDate!),
    ...[...spans.values()].flatMap((s) => [s.start, s.end]),
  ].sort();
  const from = addDays(dates[0], -4);
  const days = diffDays(from, dates[dates.length - 1]) + 12;

  const [scale, setScale] = useState<Scale>(days > 80 ? "month" : "week");
  const px = SCALES.find((s) => s.value === scale)!.px;
  const width = days * px;
  const x = (d: string) => diffDays(from, d) * px;

  // Mở ra là thấy ngay đoạn quanh hôm nay
  const box = useRef<HTMLDivElement>(null);
  const todayX = x(today);
  useEffect(() => {
    if (box.current) box.current.scrollLeft = Math.max(0, todayX - box.current.clientWidth * 0.35);
  }, [todayX]);

  const all = Array.from({ length: days }, (_, i) => addDays(from, i));
  const months = all.filter((d, i) => i === 0 || d.endsWith("-01"));
  const ticks = all.filter((d) => scale === "day" || weekdayIndexMon(d) === 0);

  if (!st.total) {
    return <p className="rounded-xl border border-dashed border-line px-4 py-6 text-sm text-muted">Dự án chưa có việc nào để vẽ biểu đồ.</p>;
  }

  return (
    <section aria-label="Biểu đồ Gantt">
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2.5">
        <div className="flex rounded-lg border border-line bg-white p-0.5" role="group" aria-label="Tỉ lệ thời gian">
          {SCALES.map((s) => (
            <button
              key={s.value}
              aria-pressed={scale === s.value}
              onClick={() => setScale(s.value)}
              className={cx("rounded-md px-3 py-1.5 text-[13px]", scale === s.value ? "bg-water font-semibold text-deep" : "text-ink-2 hover:bg-water-2")}
            >
              {s.label}
            </button>
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
          <Key className="border-leaf bg-leaf">Đã xong</Key>
          <Key className="border-sprout" style={{ background: "linear-gradient(90deg,#8cc96c 50%,#e4f3d6 50%)" }}>
            Phần đã làm
          </Key>
          <Key className="border-rust bg-rust-bg">Trễ hạn</Key>
          {payments.length > 0 && <Key className="scale-75 rotate-45 border-amber bg-amber">Hạn thu tiền</Key>}
        </ul>
      </div>

      <div ref={box} className="scroll-thin relative [--name:138px] overflow-x-auto rounded-xl border border-line bg-white sm:[--name:250px]">
        <div className="relative" style={{ width: `calc(var(--name) + ${width}px)` }}>
          <div className="flex h-12 border-b border-line bg-water-2">
            <div className={cx(NAME, "z-20 flex items-end bg-water-2 pb-1.5 text-[13px] font-medium text-ink-2")}>Công việc</div>
            <div className="relative" style={{ width }}>
              {months.map((d, i) => {
                const end = months[i + 1] ? x(months[i + 1]) : width;
                return (
                  <span
                    key={d}
                    className="absolute top-0 h-full overflow-hidden border-l border-line pt-1 pl-1.5 text-xs font-semibold whitespace-nowrap text-deep-2"
                    style={{ left: x(d), width: end - x(d) }}
                  >
                    {end - x(d) > 60 ? `Tháng ${Number(d.slice(5, 7))}` : end - x(d) > 24 ? `T${Number(d.slice(5, 7))}` : ""}
                  </span>
                );
              })}
              {scale !== "month" &&
                ticks.map((d) => (
                  <span key={d} className="absolute bottom-1 pl-1 text-[11px] text-muted" style={{ left: x(d) }}>
                    {scale === "day" ? Number(d.slice(8)) : fmtDateShort(d)}
                  </span>
                ))}
            </div>
          </div>

          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-[var(--name)]" style={{ width }} aria-hidden="true">
              {ticks.map((d) => (
                <span key={d} className="absolute inset-y-0 w-px bg-line-2" style={{ left: x(d) }} />
              ))}
              <span className="absolute inset-y-0 w-0.5 bg-deep-2" style={{ left: todayX + px / 2 }} />
            </div>

            {st.stages.map((s) => {
              const own = s.tasks.map((t) => spans.get(t.id)).filter((v) => !!v);
              const a = own.map((v) => v.start).sort()[0];
              const b = own.map((v) => v.end).sort().at(-1);
              return (
                <div key={s.id}>
                  <div className="flex h-9 border-t border-line bg-water-2/60 first:border-t-0">
                    <div className={cx(NAME, "flex items-center bg-water-2 text-[13px] font-semibold text-deep-2")}>
                      <span className="truncate" title={s.name}>
                        {s.name}
                      </span>
                    </div>
                    <div className="relative" style={{ width }}>
                      {a && b && (
                        <span className="absolute top-3.5 h-1.5 rounded-full bg-stem" style={{ left: x(a), width: x(b) - x(a) + px }} />
                      )}
                    </div>
                  </div>
                  {s.tasks.map((t) => (
                    <div key={t.id} className="group flex h-10">
                      <button
                        onClick={() => onOpen(t.id)}
                        title={t.title}
                        className={cx(NAME, "truncate text-left text-[13px] group-hover:bg-water-2", t.status === "done" ? "text-muted" : "text-ink")}
                      >
                        {t.title}
                      </button>
                      <div className="relative" style={{ width }}>
                        <Bar task={t} today={today} span={spans.get(t.id)} x={x} px={px} fallback={todayX} onOpen={onOpen} />
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}

            {payments.length > 0 && (
              <div className="flex h-10 border-t border-line">
                <div className={cx(NAME, "flex items-center text-[13px] font-semibold text-deep-2")}>Hạn thu tiền</div>
                <div className="relative" style={{ width }}>
                  {payments.map((p) => (
                    <span
                      key={p.id}
                      role="img"
                      aria-label={`${p.label}: ${fmtDate(p.dueDate)}${p.paidAt ? ", đã thu" : ""}`}
                      title={`${p.label}: ${fmtDate(p.dueDate)}${p.paidAt ? ", đã thu" : ""}`}
                      className={cx(
                        "absolute top-3.5 size-3 rotate-45 rounded-[2px] border-2",
                        p.paidAt ? "border-leaf bg-leaf" : p.dueDate! < today ? "border-rust bg-rust" : "border-amber bg-amber",
                      )}
                      style={{ left: x(p.dueDate!) + px / 2 - 6 }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">
        Vạch đậm là hôm nay, {fmtDate(today)}. Việc chưa đặt ngày bắt đầu được vẽ nối tiếp việc liền trước. Bấm vào việc để sửa ngày.
      </p>
    </section>
  );
}

function Key({ className, style, children }: { className: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className={cx("size-3 rounded-[3px] border", className)} style={style} aria-hidden="true" />
      {children}
    </li>
  );
}

function Bar({
  task,
  today,
  span,
  x,
  px,
  fallback,
  onOpen,
}: {
  task: Task;
  today: string;
  span?: { start: string; end: string };
  x: (d: string) => number;
  px: number;
  fallback: number;
  onOpen: (id: string) => void;
}) {
  if (!span) {
    return (
      <button onClick={() => onOpen(task.id)} className="absolute top-2.5 text-xs text-muted underline" style={{ left: fallback + px + 6 }}>
        Chưa đặt hạn
      </button>
    );
  }
  const done = task.status === "done";
  const late = !done && span.end < today;
  const pct = done ? 100 : task.progress;
  const w = Math.max(8, x(span.end) - x(span.start) + px);
  const text = `${task.title}: ${fmtDate(span.start)} đến ${fmtDate(span.end)}, ${pct}%, ${PEOPLE[task.assigneeId].title}${late ? `, trễ ${diffDays(span.end, today)} ngày` : ""}`;
  return (
    <button
      onClick={() => onOpen(task.id)}
      title={text}
      aria-label={text}
      className={cx(
        "absolute top-2 flex h-6 items-center justify-center overflow-hidden rounded-[7px] border hover:brightness-95",
        done ? "border-leaf bg-leaf" : late ? "border-2 border-rust bg-rust-bg" : "border-sprout bg-[#e4f3d6]",
      )}
      style={{ left: x(span.start), width: w }}
    >
      {!done && <span className={cx("absolute inset-y-0 left-0", late ? "bg-[#efb5a6]" : "bg-[#8cc96c]")} style={{ width: `${pct}%` }} />}
      {!done && w > 40 && <span className="relative text-xs font-semibold text-ink">{pct}%</span>}
    </button>
  );
}
