"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMe, useSummary } from "../AppShell";
import OverviewCharts from "./Overview";
import WeatherStrip from "./Weather";
import { ProgressBar, ScheduleChip } from "./Projects";
import { Avatar, Chip, Empty, Loading, cx } from "../ui";
import { IconCalendar, IconPlus, IconSpark, IconStamp } from "../icons";
import {
  APPROVAL_TYPES,
  EVENT_COLORS,
  EVENT_TYPES,
  PEOPLE,
  type CalEvent,
  type ProjectCard,
  type Task,
} from "@/lib/types";
import {
  diffDays,
  dueInfo,
  fmtDateShort,
  fmtMoney,
  greeting,
  longDate,
  nowHM,
  relativeTime,
  weekdayVN,
} from "@/lib/time";

export function pronoun(salutation: string) {
  return salutation.split(" ")[0];
}

function useClock() {
  const [hm, setHm] = useState(() => nowHM());
  useEffect(() => {
    const t = setInterval(() => setHm(nowHM()), 30000);
    return () => clearInterval(t);
  }, []);
  return hm;
}

export default function Dashboard() {
  const me = useMe();
  const { data: s } = useSummary();
  const hm = useClock();
  const xung = pronoun(me.user.salutation);

  if (!s) return (
      <div className="px-4 pt-5 sm:px-8">
        <Loading rows={5} />
      </div>
    );

  const dueToday = s.myOpenTasks.filter((t) => t.dueDate === s.today);
  const overdue = s.myOpenTasks.filter((t) => t.dueDate && t.dueDate < s.today);

  const parts: string[] = [];
  if (s.todayEvents.length) parts.push(`${s.todayEvents.length} lịch`);
  if (s.pendingForMe.length) parts.push(`${s.pendingForMe.length} hồ sơ chờ ${xung} duyệt`);
  if (s.needRevision.length) parts.push(`${s.needRevision.length} hồ sơ cần bổ sung`);
  if (overdue.length) parts.push(`${overdue.length} việc quá hạn`);
  if (dueToday.length) parts.push(`${dueToday.length} việc đến hạn`);
  if (s.unreadMessages) parts.push(`${s.unreadMessages} tin nhắn mới`);
  const sentence = parts.length
    ? `Hôm nay có ${parts.join(", ")}.`
    : "Hôm nay chưa có việc gì cần xử lý gấp.";

  const attention = s.pendingForMe.length + s.needRevision.length + overdue.length + dueToday.length;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5 bg-water px-4 py-5 sm:px-8 sm:py-7">
        <div className="min-w-0">
          <p className="text-[15px] text-ink-2">{longDate(s.today)}, {hm}</p>
          <h1 className="mt-1 text-[26px] leading-tight font-bold tracking-tight text-balance text-deep-2 sm:text-[32px]">
            {greeting(hm)}, {me.user.salutation}
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] text-ink-2">{sentence}</p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <QuickLink primary href="/cong-viec?tao=1" icon={<IconPlus size={17} />}>
              Giao việc
            </QuickLink>
            <QuickLink href="/trinh-ky?tao=1" icon={<IconStamp size={17} />}>
              Trình duyệt
            </QuickLink>
            <QuickLink href={`/lich?tao=1&ngay=${s.today}`} icon={<IconCalendar size={17} />}>
              Thêm lịch
            </QuickLink>
            <QuickLink href="/tro-ly-ai" icon={<IconSpark size={17} />}>
              Hỏi trợ lý
            </QuickLink>
          </div>
        </div>
        <p className="flex items-center gap-3.5 text-deep-2">
          <strong className="text-[56px] leading-none font-bold tracking-tighter sm:text-[92px]">{attention}</strong>
          <span className="text-base leading-snug font-semibold sm:text-[19px]">
            việc cần {xung}
            <br />
            xử lý hôm nay
          </span>
        </p>
        <WeatherStrip />
      </section>

      <div className="mx-auto max-w-[1400px] space-y-5 px-4 pt-5 sm:px-8 sm:pt-6">
        {s.focus && <FocusProject p={s.focus} today={s.today} />}
        <OverviewCharts data={s.overview} />
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-5">
          <div className="min-w-0 space-y-5 xl:col-span-3">
            <Panel title={`Cần ${xung} xử lý`}>
              <AttentionList />
            </Panel>
            <DayStrip events={s.todayEvents} dueToday={dueToday} hm={hm} today={s.today} />
            {s.projects.length > 0 && (
              <Panel title="Dự án đang làm" href="/du-an" linkText="Tất cả dự án">
                <ul className="-mx-2 space-y-1">
                  {s.projects.map((p) => (
                    <li key={p.id}>
                      <Link href={`/du-an?mo=${p.id}`} className="block rounded-lg px-2 py-2.5 hover:bg-water-2">
                        <span className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{p.name}</span>
                          <ScheduleChip value={p.schedule} />
                        </span>
                        <span className="mt-0.5 block truncate text-[13px] text-muted">
                          {p.overdue > 0 && <span className="text-rust">{p.overdue} việc trễ. </span>}
                          {p.nextTask ? `Tiếp theo: ${p.nextTask}` : p.client || p.code}
                        </span>
                        <ProgressBar value={p.progress} expected={p.expected} className="mt-2" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            <Panel title={`Việc của ${xung}`} href="/cong-viec" linkText="Tất cả công việc">
              {s.myOpenTasks.length === 0 ? (
                <Empty
                  title="Không còn việc nào đang mở."
                  text="Việc được giao hoặc tự tạo sẽ hiện ở đây, xếp theo hạn chót."
                />
              ) : (
                <ul className="-mx-2 space-y-1">
                  {s.myOpenTasks.slice(0, 6).map((t) => (
                    <TaskRow key={t.id} task={t} today={s.today} />
                  ))}
                </ul>
              )}
            </Panel>
          </div>
          <div className="min-w-0 space-y-5 xl:col-span-2">
            <Panel title="Lịch và nhắc hạn" href="/lich" linkText="Mở lịch">
              {s.upcoming.length === 0 ? (
                <Empty title="Chưa có lịch hay hạn chót nào trong 14 ngày tới." />
              ) : (
            <ol className="-mx-2 divide-y divide-line-2">
              {s.upcoming.slice(0, 9).map((u) => {
                const n = diffDays(s.today, u.date);
                return (
                  <li key={`${u.kind}-${u.id}`}>
                    <Link href={u.link} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-water-2">
                      <span className="w-13 shrink-0 rounded-[10px] bg-water py-1.5 text-center leading-tight">
                        <span className={cx("block text-[15px] font-semibold", n < 0 ? "text-rust" : "text-deep-2")}>
                          {fmtDateShort(u.date)}
                        </span>
                        <span className="block text-[11px] text-ink-2">{weekdayVN(u.date).replace("Thứ ", "T.")}</span>
                      </span>
                      <span
                        className="h-8 w-1 shrink-0 rounded-full"
                        style={{
                          background:
                            u.kind === "event" && u.type
                              ? EVENT_COLORS[u.type]
                              : u.kind === "approval" || u.kind === "payment" || u.kind === "document"
                                ? "var(--color-amber)"
                                : "var(--color-rust)",
                        }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{u.title}</span>
                        <span className="text-xs text-muted">
                          {u.kind === "event"
                            ? `${u.type ? EVENT_TYPES[u.type] : "Lịch"}${u.start ? ` lúc ${u.start}` : ""}`
                            : u.kind === "task"
                              ? `Hạn công việc, ${u.ownerId ? PEOPLE[u.ownerId].title : ""}`
                              : u.kind === "project"
                                ? "Hạn hoàn thành dự án"
                                : u.kind === "payment"
                                  ? "Hạn thu tiền"
                                  : u.kind === "document"
                                    ? "Giấy tờ hết hạn"
                                  : "Hạn duyệt hồ sơ"}
                        </span>
                      </span>
                      <span className={cx("shrink-0 text-xs", n <= 1 ? "font-semibold text-rust" : "text-muted")}>
                        {n < 0 ? `trễ ${-n} ngày` : n === 0 ? "hôm nay" : n === 1 ? "ngày mai" : `còn ${n} ngày`}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
              )}
            </Panel>
            <Panel title="Hoạt động gần đây">
              {s.activity.length === 0 ? (
                <Empty
                  title="Chưa có hoạt động."
                  text="Mỗi lần giao việc, trình duyệt hay thêm lịch sẽ được ghi lại ở đây."
                />
              ) : (
                <ul className="space-y-3">
                  {s.activity.slice(0, 7).map((a) => (
                    <li key={a.id} className="flex gap-3">
                      <Avatar person={PEOPLE[a.actorId]} size={26} />
                      <Link href={a.link} className="min-w-0 flex-1 text-sm leading-snug hover:underline">
                        {a.text}
                        <span className="block text-xs text-muted">{relativeTime(a.createdAt)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}

/** Dự án đang có nhiều dấu hiệu rủi ro nhất, kèm lý do */
function FocusProject({ p, today }: { p: ProjectCard; today: string }) {
  return (
    <section
      aria-label="Dự án cần chú ý nhất"
      className="grid grid-cols-1 gap-x-10 gap-y-4 rounded-2xl border border-[#ecc9bf] bg-[#fdf5f2] p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(260px,360px)_auto] lg:items-center"
    >
      <div className="min-w-0">
        <h2 className="text-[13px] font-semibold text-rust">Dự án cần chú ý nhất</h2>
        <p className="mt-0.5 text-lg leading-snug font-bold text-ink sm:text-[19px]">{p.name}</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {p.reasons.map((r) => (
            <li key={r}>
              <Chip tone="rust">{r}</Chip>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <ProgressBar value={p.progress} expected={p.expected} />
        <p className="mt-1.5 text-[13px] text-ink-2">
          Đã làm {p.progress}%{p.expected !== undefined && `, thời gian đã qua ${p.expected}%`}
          {p.dueDate && `. ${dueInfo(p.dueDate, today).text}`}
        </p>
      </div>
      <Link href={`/du-an?mo=${p.id}`} className="btn btn-secondary h-11 justify-self-start px-4 text-sm">
        Mở dự án
      </Link>
    </section>
  );
}

function QuickLink({
  href,
  icon,
  primary,
  children,
}: {
  href: string;
  icon: React.ReactNode;
  primary?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={cx("btn h-11 px-4 text-sm", primary ? "btn-primary" : "btn-secondary")}>
      {icon}
      {children}
    </Link>
  );
}

function Panel({
  title,
  href,
  linkText,
  children,
}: {
  title: string;
  href?: string;
  linkText?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold text-deep-2 sm:text-[19px]">{title}</h2>
        {href && (
          <Link href={href} className="shrink-0 text-sm text-deep underline underline-offset-2 hover:text-deep-2">
            {linkText}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function AttentionRow({
  href,
  title,
  sub,
  chip,
  action,
}: {
  href: string;
  title: string;
  sub?: React.ReactNode;
  chip: React.ReactNode;
  action: string;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3.5 gap-y-2 py-3">
      <span className="min-w-0 flex-[1_1_200px]">
        <span className="block text-[15px] leading-snug font-medium">{title}</span>
        {sub && <span className="mt-0.5 block truncate text-[13px] text-muted">{sub}</span>}
      </span>
      {chip}
      <Link href={href} aria-label={`${action}: ${title}`} className="btn btn-secondary h-11 px-4 text-sm">
        {action}
      </Link>
    </li>
  );
}

function AttentionList() {
  const me = useMe();
  const { data: s } = useSummary();
  if (!s) return null;
  // Việc quá hạn lên trước, rồi tới việc đến hạn hôm nay
  const due = s.myOpenTasks
    .filter((t) => t.dueDate && t.dueDate <= s.today)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  if (!s.pendingForMe.length && !s.needRevision.length && !due.length) {
    return (
      <Empty
        title="Không có gì đang chờ."
        text={`Hồ sơ trình ${pronoun(me.user.salutation)} duyệt, hồ sơ bị yêu cầu bổ sung và việc đến hạn sẽ xuất hiện ở đây.`}
      />
    );
  }
  return (
    <ul className="divide-y divide-line-2 border-t border-line-2">
      {s.pendingForMe.map((a) => (
        <AttentionRow
          key={a.id}
          href={`/trinh-ky?mo=${a.id}`}
          title={a.title}
          sub={`${a.code}, ${APPROVAL_TYPES[a.type].toLowerCase()}${a.amount ? `, ${fmtMoney(a.amount)}` : ""}, trình ${relativeTime(a.createdAt)}`}
          chip={<Chip tone="amber">Chờ duyệt</Chip>}
          action="Xem, duyệt"
        />
      ))}
      {s.needRevision.map((a) => (
        <AttentionRow
          key={a.id}
          href={`/trinh-ky?mo=${a.id}`}
          title={a.title}
          sub={a.decisionNote}
          chip={<Chip tone="rust">Cần bổ sung</Chip>}
          action="Bổ sung"
        />
      ))}
      {due.map((t) => (
        <AttentionRow
          key={t.id}
          href={`/cong-viec?mo=${t.id}`}
          title={t.title}
          sub={t.category}
          chip={<Chip tone={t.dueDate! < s.today ? "rust" : "amber"}>{dueInfo(t.dueDate!, s.today).text}</Chip>}
          action="Mở việc"
        />
      ))}
    </ul>
  );
}

function TaskRow({ task, today }: { task: Task; today: string }) {
  const due = task.dueDate ? dueInfo(task.dueDate, today) : null;
  return (
    <li>
      <Link
        href={`/cong-viec?mo=${task.id}`}
        className="block rounded-lg px-2 py-2.5 hover:bg-water-2"
      >
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{task.title}</span>
          {due && (
            <Chip tone={due.tone === "over" ? "rust" : due.tone === "later" ? "neutral" : "amber"}>{due.text}</Chip>
          )}
        </div>
        <div className="mt-2 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-line-2">
            <div className="h-full bar-fill rounded-full bg-sprout" style={{ width: `${task.progress}%` }} />
          </div>
          <span className="w-9 text-right text-xs text-muted">{task.progress}%</span>
        </div>
      </Link>
    </li>
  );
}

/* ---------------- Dải nhịp ngày ----------------
   Trục giờ như biểu đồ quan trắc; phần đã qua trong ngày được "dâng nước". */

function toMin(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}

function DayStrip({ events, dueToday, hm, today }: { events: CalEvent[]; dueToday: Task[]; hm: string; today: string }) {
  const timed = events.filter((e) => e.start);
  const allDay = events.filter((e) => !e.start);

  let startH = 7;
  let endH = 19;
  for (const e of timed) {
    startH = Math.min(startH, Math.floor(toMin(e.start!) / 60));
    endH = Math.max(endH, Math.ceil(toMin(e.end ?? e.start!) / 60) + (e.end ? 0 : 1));
  }
  const startMin = startH * 60;
  const total = (endH - startH) * 60;
  const pct = (m: number) => ((m - startMin) / total) * 100;

  // Xếp lịch chồng giờ vào các làn khác nhau
  const lanesEnd: number[] = [];
  const placed = timed
    .map((e) => {
      const s = toMin(e.start!);
      const en = e.end ? toMin(e.end) : s + 60;
      return { e, s, en };
    })
    .sort((a, b) => a.s - b.s)
    .map((p) => {
      let lane = lanesEnd.findIndex((end) => end <= p.s);
      if (lane === -1) {
        lane = lanesEnd.length;
        lanesEnd.push(p.en);
      } else lanesEnd[lane] = p.en;
      return { ...p, lane };
    });
  const lanes = Math.max(1, lanesEnd.length);

  const now = toMin(hm);
  const nowPct = Math.max(0, Math.min(100, pct(now)));
  const inDay = now >= startMin && now <= endH * 60;
  const hours = Array.from({ length: endH - startH + 1 }, (_, i) => startH + i);

  return (
    <section className="rounded-2xl border border-line bg-white p-4 sm:p-5" aria-label="Nhịp ngày hôm nay">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold text-deep-2 sm:text-[19px]">Nhịp ngày hôm nay</h2>
        <p className="text-sm text-muted">
          {timed.length + allDay.length === 0
            ? "Chưa có lịch nào hôm nay"
            : `${timed.length + allDay.length} lịch`}
          {inDay ? `, bây giờ ${hm}` : now > endH * 60 ? ", đã hết giờ làm việc" : ""}
        </p>
      </div>

      {(allDay.length > 0 || dueToday.length > 0) && (
        <div className="mb-3 flex flex-wrap gap-2">
          {allDay.map((e) => (
            <Link
              key={e.id}
              href={`/lich?ngay=${today}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs font-medium hover:bg-water-2"
            >
              <span className="size-2 rounded-full" style={{ background: EVENT_COLORS[e.type] }} />
              Cả ngày: {e.title}
            </Link>
          ))}
          {dueToday.map((t) => (
            <Link
              key={t.id}
              href={`/cong-viec?mo=${t.id}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-rust-bg px-2.5 py-1 text-xs font-medium text-rust hover:underline"
            >
              Hạn hôm nay: {t.title}
            </Link>
          ))}
        </div>
      )}

      <div className="scroll-thin -mx-1 overflow-x-auto px-1">
        <div className="relative min-w-[540px]">
          {/* Thang giờ */}
          <div className="relative h-5 text-[11px] text-muted">
            {hours.map((h) => (
              <span
                key={h}
                className={cx(
                  "absolute",
                  h === startH ? "" : h === endH ? "-translate-x-full" : "-translate-x-1/2",
                )}
                style={{ left: `${pct(h * 60)}%` }}
              >
                {h}h
              </span>
            ))}
          </div>
          <div
            className="relative overflow-hidden rounded-lg border border-line-2 bg-water-2"
            style={{ height: lanes * 40 + 16 }}
          >
            {/* Mực nước: phần thời gian đã qua */}
            <div
              className="anim-fill absolute inset-y-0 left-0 bg-water"
              style={{ width: `${nowPct}%` }}
              aria-hidden="true"
            />
            {/* Vạch giờ và nửa giờ */}
            {hours.map((h) => (
              <span key={h} className="absolute inset-y-0 w-px bg-deep/10" style={{ left: `${pct(h * 60)}%` }} />
            ))}
            {hours.slice(0, -1).map((h) => (
              <span
                key={`half-${h}`}
                className="absolute bottom-0 h-2 w-px bg-deep/15"
                style={{ left: `${pct(h * 60 + 30)}%` }}
              />
            ))}
            {placed.map(({ e, s, en, lane }) => (
              <Link
                key={e.id}
                href={`/lich?ngay=${today}`}
                title={`${e.start}${e.end ? `–${e.end}` : ""} ${e.title}`}
                className="absolute flex items-center overflow-hidden rounded-md px-2 text-xs font-medium text-white hover:brightness-110"
                style={{
                  left: `${pct(s)}%`,
                  width: `max(${pct(en) - pct(s)}%, 72px)`,
                  top: 8 + lane * 40,
                  height: 32,
                  background: EVENT_COLORS[e.type],
                }}
              >
                <span className="truncate">
                  {e.start} {e.title}
                </span>
              </Link>
            ))}
            {inDay && (
              <span className="absolute inset-y-0 w-0.5 bg-deep" style={{ left: `${nowPct}%` }} aria-hidden="true">
                <span className="absolute -top-0.5 -left-[3px] size-2 rounded-full bg-deep" />
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
