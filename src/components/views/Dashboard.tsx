"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMe, useSummary } from "../AppShell";
import { ProgressBar } from "./Projects";
import { Avatar, Chip, Empty, Loading, cx } from "../ui";
import { IconCalendar, IconSpark, IconStamp, IconTasks } from "../icons";
import {
  APPROVAL_TYPES,
  EVENT_COLORS,
  EVENT_TYPES,
  PEOPLE,
  type CalEvent,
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

  if (!s) return <Loading rows={5} />;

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

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted">{longDate(s.today)}</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-[28px]">
            {greeting(hm)}, {me.user.salutation}
          </h2>
          <p className="mt-1.5 max-w-2xl text-[15px] text-ink-2">{sentence}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <QuickLink href="/cong-viec?tao=1" icon={<IconTasks size={16} />}>
            Giao việc
          </QuickLink>
          <QuickLink href="/trinh-ky?tao=1" icon={<IconStamp size={16} />}>
            Trình ký
          </QuickLink>
          <QuickLink href={`/lich?tao=1&ngay=${s.today}`} icon={<IconCalendar size={16} />}>
            Thêm lịch
          </QuickLink>
          <QuickLink href="/tro-ly-ai" icon={<IconSpark size={16} />}>
            Hỏi trợ lý
          </QuickLink>
        </div>
      </section>

      <DayStrip events={s.todayEvents} dueToday={dueToday} hm={hm} today={s.today} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <section className="lg:col-span-3">
          <SectionHead title={`Cần ${xung} xử lý`} />
          <AttentionList />
        </section>
        <section className="lg:col-span-2">
          <SectionHead title="14 ngày tới" href="/lich" linkText="Mở lịch" />
          {s.upcoming.length === 0 ? (
            <Empty title="Chưa có lịch hay hạn chót nào trong 14 ngày tới." />
          ) : (
            <ol className="divide-y divide-line-2 rounded-xl border border-line bg-white">
              {s.upcoming.slice(0, 9).map((u) => {
                const n = diffDays(s.today, u.date);
                return (
                  <li key={`${u.kind}-${u.id}`}>
                    <Link href={u.link} className="flex items-center gap-3 px-4 py-2.5 hover:bg-water-2">
                      <span className="w-12 shrink-0 text-center leading-tight">
                        <span className={cx("block text-[15px] font-semibold", n < 0 ? "text-rust" : "text-ink")}>
                          {fmtDateShort(u.date)}
                        </span>
                        <span className="block text-[11px] text-muted">{weekdayVN(u.date).replace("Thứ ", "T.")}</span>
                      </span>
                      <span
                        className="h-8 w-1 shrink-0 rounded-full"
                        style={{
                          background:
                            u.kind === "event" && u.type
                              ? EVENT_COLORS[u.type]
                              : u.kind === "approval" || u.kind === "payment"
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
        </section>
      </div>

      {s.projects.length > 0 && (
        <section>
          <SectionHead title="Dự án đang làm" href="/du-an" linkText="Tất cả dự án" />
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {s.projects.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/du-an?mo=${p.id}`}
                  className="block h-full rounded-xl border border-line bg-white px-4 py-3 hover:border-deep-3/40"
                >
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                    {p.overdue > 0 && <Chip tone="rust">{p.overdue} việc trễ</Chip>}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {p.nextTask ? `Tiếp theo: ${p.nextTask}` : p.client || p.code}
                  </span>
                  <ProgressBar value={p.progress} expected={p.expected} className="mt-2.5" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <section className="lg:col-span-3">
          <SectionHead title={`Việc của ${xung}`} href="/cong-viec" linkText="Tất cả công việc" />
          {s.myOpenTasks.length === 0 ? (
            <Empty
              title="Không còn việc nào đang mở."
              text="Việc được giao hoặc tự tạo sẽ hiện ở đây, xếp theo hạn chót."
            />
          ) : (
            <ul className="space-y-2">
              {s.myOpenTasks.slice(0, 6).map((t) => (
                <TaskRow key={t.id} task={t} today={s.today} />
              ))}
            </ul>
          )}
        </section>
        <section className="lg:col-span-2">
          <SectionHead title="Hoạt động gần đây" />
          {s.activity.length === 0 ? (
            <Empty title="Chưa có hoạt động." text="Mỗi lần giao việc, trình ký hay thêm lịch sẽ được ghi lại ở đây." />
          ) : (
            <ul className="space-y-3">
              {s.activity.slice(0, 7).map((a) => (
                <li key={a.id} className="flex gap-3">
                  <Avatar person={PEOPLE[a.actorId]} size={24} />
                  <Link href={a.link} className="min-w-0 flex-1 text-sm leading-snug hover:underline">
                    {a.text}
                    <span className="block text-xs text-muted">{relativeTime(a.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function QuickLink({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-sm font-medium text-ink hover:border-deep-3/40 hover:bg-water-2"
    >
      <span className="text-deep-3">{icon}</span>
      {children}
    </Link>
  );
}

function SectionHead({ title, href, linkText }: { title: string; href?: string; linkText?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <h3 className="text-[15px] font-semibold">{title}</h3>
      {href && (
        <Link href={href} className="text-sm text-deep-3 hover:underline">
          {linkText}
        </Link>
      )}
    </div>
  );
}

function AttentionList() {
  const me = useMe();
  const { data: s } = useSummary();
  if (!s) return null;
  const overdue = s.myOpenTasks.filter((t) => t.dueDate && t.dueDate < s.today);
  const empty = !s.pendingForMe.length && !s.needRevision.length && !overdue.length;
  if (empty) {
    return (
      <Empty
        title="Không có gì đang chờ."
        text={`Hồ sơ trình ${pronoun(me.user.salutation)} duyệt, hồ sơ bị yêu cầu bổ sung và việc quá hạn sẽ xuất hiện ở đây.`}
      />
    );
  }
  return (
    <ul className="divide-y divide-line-2 rounded-xl border border-line bg-white">
      {s.pendingForMe.map((a) => (
        <li key={a.id}>
          <Link href={`/trinh-ky?mo=${a.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-water-2">
            <Chip tone="amber">Chờ duyệt</Chip>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{a.title}</span>
              <span className="text-xs text-muted">
                {a.code}, {APPROVAL_TYPES[a.type].toLowerCase()}
                {a.amount ? `, ${fmtMoney(a.amount)}` : ""}, trình {relativeTime(a.createdAt)}
              </span>
            </span>
            <Avatar person={PEOPLE[a.submitterId]} size={24} />
          </Link>
        </li>
      ))}
      {s.needRevision.map((a) => (
        <li key={a.id}>
          <Link href={`/trinh-ky?mo=${a.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-water-2">
            <Chip tone="rust">Cần bổ sung</Chip>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{a.title}</span>
              <span className="block truncate text-xs text-muted">{a.decisionNote}</span>
            </span>
          </Link>
        </li>
      ))}
      {overdue.map((t) => (
        <li key={t.id}>
          <Link href={`/cong-viec?mo=${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-water-2">
            <Chip tone="rust">{dueInfo(t.dueDate!, s.today).text}</Chip>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.title}</span>
          </Link>
        </li>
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
        className="block rounded-xl border border-line bg-white px-4 py-3 hover:border-deep-3/40"
      >
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{task.title}</span>
          {due && (
            <Chip tone={due.tone === "over" ? "rust" : due.tone === "later" ? "neutral" : "amber"}>{due.text}</Chip>
          )}
        </div>
        <div className="mt-2 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line-2">
            <div className="h-full rounded-full bg-deep-3" style={{ width: `${task.progress}%` }} />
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
        <h3 className="text-[15px] font-semibold">Nhịp ngày hôm nay</h3>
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
        <div className="relative min-w-[640px]">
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
