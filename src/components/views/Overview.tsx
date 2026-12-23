"use client";

import Link from "next/link";
import type { Overview } from "@/lib/types";
import { fmtMoney } from "@/lib/time";
import { cx } from "../ui";

/* Ba biểu đồ toàn cảnh công ty: khối lượng việc, nhịp hoàn thành, tiền hợp đồng.
   Màu theo ý nghĩa: đỏ gạch = trễ, vàng = sắp tới hạn, xanh = ổn. */

const RED = "var(--color-rust)";
const AMBER = "#d99a2b";
const GREEN = "var(--color-deep)";
const GREY = "#b9c4b2";

/** Số tiền rút gọn: 185 triệu, 1,2 tỷ */
export function shortMoney(n: number): string {
  const f = (v: number, digits: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits }).format(v);
  if (n >= 999_500_000) return `${f(n / 1e9, 2)} tỷ`;
  if (n >= 1e6) return `${f(n / 1e6, n < 1e7 ? 1 : 0)} triệu`;
  return fmtMoney(n);
}

export default function OverviewCharts({ data }: { data: Overview }) {
  return (
    <section aria-label="Toàn cảnh công ty" className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
      <OpenTasks data={data} />
      <DoneByWeek weeks={data.weeks} />
      <Money money={data.money} />
    </section>
  );
}

function Card({
  title,
  value,
  note,
  href,
  className,
  children,
}: {
  title: string;
  value: string;
  note: string;
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cx("flex min-w-0 flex-col rounded-2xl border border-line bg-white p-4 sm:p-5", className)}>
      <h2 className="text-[15px] font-semibold text-ink-2">
        <Link href={href} className="hover:underline">
          {title}
        </Link>
      </h2>
      <p className="mt-1 mb-4 flex flex-wrap items-baseline gap-x-2">
        <strong className="text-[30px] leading-tight font-bold tracking-tight text-deep-2">{value}</strong>
        <span className="text-sm text-muted">{note}</span>
      </p>
      <div className="mt-auto">{children}</div>
    </div>
  );
}

/** Khung chú thích hiện khi rê chuột hoặc chuyển tới bằng phím Tab */
function Tip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      role="tooltip"
      className={cx(
        "pointer-events-none absolute bottom-full z-10 mb-1.5 rounded-lg bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
        className,
      )}
    >
      {children}
    </span>
  );
}

function OpenTasks({ data }: { data: Overview }) {
  const parts = [
    { name: "Quá hạn", n: data.due.late, color: RED },
    { name: "Đến hạn trong 7 ngày", n: data.due.soon, color: AMBER },
    { name: "Còn thời gian", n: data.due.later, color: GREEN },
    { name: "Chưa đặt hạn", n: data.due.none, color: GREY },
  ];
  return (
    <Card title="Việc đang mở của công ty" value={String(data.openTasks)} note="việc chưa xong" href="/cong-viec">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-line-2" aria-hidden="true">
        {parts
          .filter((p) => p.n > 0)
          .map((p) => (
            <span key={p.name} style={{ flexGrow: p.n, flexBasis: 0, background: p.color }} />
          ))}
      </div>
      <ul className="mt-3.5 space-y-1.5 text-sm">
        {parts.map((p) => (
          <li key={p.name} className="flex items-center gap-2.5">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} aria-hidden="true" />
            <span className="flex-1 text-ink-2">{p.name}</span>
            <span className="font-semibold">{p.n}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DoneByWeek({ weeks }: { weeks: Overview["weeks"] }) {
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const last = weeks.length - 1;
  const total = weeks.reduce((n, w) => n + w.count, 0);
  const peak = weeks.findIndex((w) => w.count === max);
  return (
    <Card title="Việc hoàn thành theo tuần" value={String(weeks[last].count)} note={`việc tuần này, ${total} trong ${weeks.length} tuần`} href="/cong-viec">
      <ul className="flex h-[108px] items-end border-b border-line">
        {weeks.map((w, i) => (
          <li key={w.label} className="h-full min-w-0 flex-1">
            <span
              tabIndex={0}
              aria-label={`Tuần ${w.range}: ${w.count} việc`}
              className="group relative flex h-full flex-col items-center justify-end rounded-t-md hover:bg-water-2"
            >
              {(i === last || i === peak) && w.count > 0 && <span className="mb-1 text-xs font-semibold text-ink-2">{w.count}</span>}
              <span
                className="w-5 max-w-[70%] rounded-t"
                style={{ height: `${(w.count / max) * 80}px`, background: i === last ? GREEN : "var(--color-stem)" }}
              />
              <Tip className={i < 2 ? "left-0" : i > last - 2 ? "right-0" : ""}>
                Tuần {w.range}: {w.count} việc
              </Tip>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-1.5 flex text-center text-[11px] text-muted" aria-hidden="true">
        {weeks.map((w, i) => (
          <span key={w.label} className="flex-1 whitespace-nowrap">
            {i === last ? "Nay" : (last - i) % 2 === 0 ? w.label : ""}
          </span>
        ))}
      </div>
    </Card>
  );
}

function Money({ money }: { money: Overview["money"] }) {
  const { total, paid, rows } = money;
  const max = Math.max(1, ...rows.map((r) => r.amount));
  const pct = total ? Math.round((paid / total) * 100) : 0;
  return (
    <Card
      title="Tiền hợp đồng cần thu"
      value={shortMoney(total - paid)}
      note={total ? `đã thu ${shortMoney(paid)} (${pct}%)` : "chưa nhập đợt thanh toán nào"}
      href="/du-an"
      className="md:col-span-2 xl:col-span-1"
    >
      <ul className="space-y-2.5 text-sm">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[84px_1fr_auto] items-center gap-3" title={fmtMoney(r.amount)}>
            <span className="text-ink-2">{r.label}</span>
            <span className="h-3">
              <span
                className="block h-full rounded-r"
                style={{ width: `${(r.amount / max) * 100}%`, background: r.late ? RED : GREEN }}
              />
            </span>
            <span className="min-w-[68px] text-right font-semibold">{r.amount ? shortMoney(r.amount) : "0"}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
