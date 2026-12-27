"use client";

import { createPortal } from "react-dom";
import Link from "next/link";
import { FINANCE_NOTE, brief, change, mil, monthName, type Finance, type FinanceRow, type MonthPoint } from "@/lib/finance";
import { fmtDate, fmtMoney, todayISO } from "@/lib/time";
import { showCell, type Report } from "@/lib/reports";
import { useMe } from "../AppShell";
import { LogoFull } from "../Logo";
import { cx } from "../ui";

/* Báo cáo tài chính một trang: số chính, xu hướng 12 tháng, bảng so sánh, chỉ số kinh doanh.
   Màn hình và bản in dùng chung các phần ở đây. */

const INCOME = "var(--color-deep)";
const COST = "#d99a2b";
const NET = "var(--color-ink)";

const TONE = { good: "text-leaf", bad: "text-rust", flat: "text-ink-2" };
const signed = (n: number, f: (n: number) => string) => (n > 0 ? "+" : "") + f(n);
const span = (s: { from: string; to: string }) => `${fmtDate(s.from)} đến ${fmtDate(s.to)}`;

const CARDS: Record<string, string> = {
  income: "Thu từ khách hàng",
  cost: "Chi cho dự án",
  net: "Chênh lệch thu chi",
  owed: "Còn phải thu",
};

export default function FinanceView({ f }: { f: Finance }) {
  return (
    <div className="space-y-5">
      <Headline f={f} />
      {f.alerts.length > 0 && (
        <section aria-label="Điểm cần chú ý" className="rounded-2xl bg-water px-5 py-4">
          <h2 className="text-[15px] font-semibold text-deep-2">Điểm cần chú ý</h2>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed marker:text-stem">
            {f.alerts.map((a) => (
              <li key={a.text} className={a.bad ? "text-rust" : "text-ink-2"}>
                {a.href ? (
                  <Link href={a.href} className="hover:underline">
                    {a.text}
                  </Link>
                ) : (
                  a.text
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        <Trend months={f.months} />
        <Compare f={f} />
      </div>
      <Indicators f={f} />
    </div>
  );
}

function Headline({ f }: { f: Finance }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line lg:grid-cols-4">
      {Object.entries(CARDS).map(([key, label]) => {
        const r = f.rows.find((x) => x.key === key)!;
        return (
          <div key={key} className="min-w-0 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
            <dt className="text-[13px] text-ink-2 sm:text-sm">{label}</dt>
            <dd>
              <span
                title={fmtMoney(r.now)}
                className={cx("block text-xl font-bold tracking-tight whitespace-nowrap sm:text-[26px] sm:leading-9", r.now < 0 ? "text-rust" : "text-deep-2")}
              >
                {brief(r.now)}
              </span>
              <Delta r={r} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function Delta({ r }: { r: FinanceRow }) {
  const c = change(r);
  if (!c.diff) return <span className="text-[13px] text-muted">Không đổi</span>;
  return (
    <span className={cx("block text-[13px]", TONE[c.tone])}>
      <span aria-hidden="true">{c.diff > 0 ? "▲" : "▼"} </span>
      {c.diff > 0 ? "Tăng" : "Giảm"} {brief(Math.abs(c.diff))}
      {c.pct !== undefined && ` (${Math.abs(c.pct)}%)`}
    </span>
  );
}

/* ---------------- Xu hướng 12 tháng ---------------- */

/** Thang đo tròn số, luôn có vạch 0 */
function scale(months: MonthPoint[]) {
  const hi = Math.max(1e6, ...months.flatMap((m) => [m.income, m.cost, m.net]));
  const lo = Math.min(0, ...months.map((m) => m.net));
  const raw = (hi - lo) / 4;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * unit).find((s) => s >= raw)!;
  const top = Math.ceil(hi / step) * step;
  const bottom = Math.floor(lo / step) * step;
  const ticks = Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, i) => bottom + i * step);
  return { ticks, y: (v: number) => ((top - v) / (top - bottom)) * 100 };
}

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
      {[
        ["Thu", INCOME],
        ["Chi", COST],
      ].map(([name, color]) => (
        <li key={name} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: color }} aria-hidden="true" />
          {name}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="h-0.5 w-4" style={{ background: NET }} aria-hidden="true" />
        Chênh lệch
      </li>
    </ul>
  );
}

function Trend({ months }: { months: MonthPoint[] }) {
  return (
    <section aria-labelledby="xu-huong" className="flex min-w-0 flex-col rounded-2xl border border-line bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="xu-huong" className="text-[17px] font-bold text-deep-2">
          Thu chi 12 tháng
        </h2>
        <Legend />
      </div>
      <Chart months={months} className="mt-4 h-[300px] xl:h-auto xl:min-h-[300px] xl:flex-1" />
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-medium text-deep">Xem bảng số liệu</summary>
        <table className="mt-2 w-full tabular-nums">
          <caption className="pb-1 text-left text-[13px] text-muted">Đơn vị: triệu đồng</caption>
          <thead className="text-xs text-ink-2">
            <tr>
              <th className="py-1.5 text-left font-medium">Tháng</th>
              <th className="py-1.5 text-right font-medium">Thu</th>
              <th className="py-1.5 text-right font-medium">Chi</th>
              <th className="py-1.5 text-right font-medium">Chênh lệch</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-2">
            {months.map((m) => (
              <tr key={m.key}>
                <td className="py-1.5">{monthName(m.key)}</td>
                <td className="py-1.5 text-right">{mil(m.income)}</td>
                <td className="py-1.5 text-right">{mil(m.cost)}</td>
                <td className={cx("py-1.5 text-right", m.net < 0 && "text-rust")}>{mil(m.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

function Chart({ months, className }: { months: MonthPoint[]; className: string }) {
  const { ticks, y } = scale(months);
  const n = months.length;
  const x = (i: number) => ((i + 0.5) / n) * 100;
  const zero = y(0);
  const bar = (v: number) => ({ bottom: `${100 - zero}%`, height: `${zero - y(v)}%` });
  return (
    <div className={cx("chart flex flex-col", className)}>
      <div className="flex min-h-0 flex-1">
        <div className="relative w-11 shrink-0 text-[11px] text-muted" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="absolute right-2 -translate-y-1/2 whitespace-nowrap" style={{ top: `${y(t)}%` }}>
              {mil(t)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          {ticks.map((t) => (
            <span key={t} className={cx("absolute inset-x-0 h-px", t ? "bg-line-2" : "bg-stem")} style={{ top: `${y(t)}%` }} aria-hidden="true" />
          ))}
          <ul className="absolute inset-0 flex">
            {months.map((m, i) => (
              <li key={m.key} className="min-w-0 flex-1">
                <span
                  tabIndex={0}
                  aria-label={`Tháng ${monthName(m.key)}: thu ${brief(m.income)}, chi ${brief(m.cost)}, chênh lệch ${brief(m.net)}`}
                  className={cx("group relative block h-full hover:bg-water-2", m.active && "bg-water-2")}
                >
                  <span className="absolute right-1/2 mr-px w-[34%] max-w-4 rounded-t" style={{ ...bar(m.income), background: INCOME }} />
                  <span className="absolute left-1/2 ml-px w-[34%] max-w-4 rounded-t" style={{ ...bar(m.cost), background: COST }} />
                  <span
                    role="tooltip"
                    className={cx(
                      "pointer-events-none absolute top-1 z-20 rounded-lg bg-ink px-3 py-2 text-xs leading-relaxed whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
                      i < n / 2 ? "left-full" : "right-full",
                    )}
                  >
                    <strong className="font-semibold">Tháng {monthName(m.key)}</strong>
                    <br />
                    Thu {brief(m.income)}
                    <br />
                    Chi {brief(m.cost)}
                    <br />
                    Chênh lệch {brief(m.net)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
            <polyline
              points={months.map((m, i) => `${x(i)},${y(m.net)}`).join(" ")}
              fill="none"
              stroke={NET}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {months.map((m, i) => (
            <span
              key={m.key}
              aria-hidden="true"
              className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full border-2 border-white"
              style={{ left: `${x(i)}%`, top: `${y(m.net)}%`, background: NET }}
            />
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex pl-11 text-center text-[11px] leading-tight text-muted" aria-hidden="true">
        {months.map((m, i) => {
          const month = Number(m.key.slice(5));
          return (
            <span key={m.key} className={cx("min-w-0 flex-1", m.active && "font-semibold text-deep")}>
              T{month}
              {(i === 0 || month === 1) && <span className="block font-normal text-muted">{m.key.slice(0, 4)}</span>}
            </span>
          );
        })}
      </div>
      <p className="mt-1 text-[11px] text-muted">Đơn vị: triệu đồng. Nền xanh nhạt là kỳ đang xem.</p>
    </div>
  );
}

/* ---------------- Bảng so sánh biến động ---------------- */

const STRONG = ["income", "cost", "net", "owed"];

function Compare({ f }: { f: Finance }) {
  return (
    <section aria-labelledby="bien-dong" className="min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5">
      <h2 id="bien-dong" className="text-[17px] font-bold text-deep-2">
        So sánh biến động
      </h2>
      <p className="mt-0.5 text-[13px] text-muted">Kỳ so sánh: {span(f.before)}. Đơn vị: triệu đồng.</p>
      <CompareTable rows={f.rows} />
    </section>
  );
}

function CompareTable({ rows }: { rows: FinanceRow[] }) {
  return (
    <table className="mt-3 w-full text-[13px] tabular-nums sm:text-sm">
      <thead className="text-xs text-ink-2">
        <tr className="border-b border-line">
          <th className="py-2 pr-2 text-left font-medium">Chỉ tiêu</th>
          <th className="px-1.5 py-2 text-right font-medium">Kỳ này</th>
          <th className="px-1.5 py-2 text-right font-medium">So sánh</th>
          <th className="px-1.5 py-2 text-right font-medium">Thay đổi</th>
          <th className="py-2 pl-1.5 text-right font-medium">%</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line-2">
        {rows.map((r) => {
          const c = change(r);
          return (
            <tr key={r.key} className={cx(STRONG.includes(r.key) && "font-semibold", r.key === "net" && "bg-water-2")}>
              <td className={cx("py-2 pr-2", r.sub && "pl-4 text-ink-2")}>{r.label}</td>
              <td className={cx("px-1.5 py-2 text-right whitespace-nowrap", r.now < 0 && "text-rust")}>{mil(r.now)}</td>
              <td className="px-1.5 py-2 text-right font-normal whitespace-nowrap text-ink-2">{mil(r.before)}</td>
              <td className={cx("px-1.5 py-2 text-right whitespace-nowrap", TONE[c.tone])}>{signed(c.diff, mil)}</td>
              <td className={cx("py-2 pl-1.5 text-right font-normal whitespace-nowrap", TONE[c.tone])}>
                {c.pct === undefined ? "" : signed(c.pct, (n) => `${n < 0 ? "−" : ""}${Math.abs(n)}%`)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/* ---------------- Chỉ số kinh doanh ---------------- */

function Indicators({ f }: { f: Finance }) {
  return (
    <section aria-labelledby="chi-so" className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <h2 id="chi-so" className="text-[17px] font-bold text-deep-2">
        Chỉ số kinh doanh
      </h2>
      <dl className="mt-3 grid gap-x-10 md:grid-cols-2">
        {f.indicators.map((x) => (
          <div key={x.label} className="flex items-start justify-between gap-4 border-t border-line-2 py-2.5">
            <dt className="min-w-0">
              <span className="block text-sm font-medium">{x.label}</span>
              <span className="block text-[13px] leading-snug text-muted">{x.note}</span>
            </dt>
            <dd className={cx("max-w-[45%] shrink-0 text-right", /\d/.test(x.value) ? "text-lg font-bold tracking-tight" : "text-sm", x.bad ? "text-rust" : /\d/.test(x.value) ? "text-deep-2" : "text-muted")}>
              {x.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ---------------- Bản in một trang A4 ngang ---------------- */

const PRINT_ROWS = 6;

export function PrintFinance({ f, r }: { f: Finance; r: Report }) {
  const me = useMe();
  // Cột giữ lại trên bản in: mã, tên, giá trị hợp đồng, thu, chi, chênh lệch, còn phải thu
  const cols = [0, 1, 2, 3, 4, 5, 6];
  const size = (row: Report["rows"][number]) => Number(row.cells[3] ?? 0) + Number(row.cells[4] ?? 0);
  const list = [...r.rows].sort((a, b) => size(b) - size(a) || Number(b.cells[6] ?? 0) - Number(a.cells[6] ?? 0));
  const rest = list.length > PRINT_ROWS ? list.slice(PRINT_ROWS - 1) : [];
  const shown = rest.length ? list.slice(0, PRINT_ROWS - 1) : list;
  const num = (j: number) => (j > 1 ? "num" : undefined);
  return createPortal(
    <div className="print-root print-wide print-finance">
      <header>
        <LogoFull className="h-auto w-[42mm]" />
        <div>
          <h1>Báo cáo tài chính</h1>
          <p>
            Kỳ {span(f.now)}, so với {span(f.before)}. Người lập: {me.user.name}, ngày {fmtDate(todayISO())}
          </p>
        </div>
      </header>
      <Headline f={f} />
      <div className="pf-two">
        <div>
          <div className="pf-title">
            <h2>Thu chi 12 tháng</h2>
            <Legend />
          </div>
          <Chart months={f.months} className="h-[58mm]" />
        </div>
        <div>
          <h2>So sánh biến động (triệu đồng)</h2>
          <CompareTable rows={f.rows} />
        </div>
      </div>
      <div className="pf-two">
        <div>
          <h2>Thu chi theo dự án (triệu đồng)</h2>
          <table>
            <thead>
              <tr>
                {cols.map((j) => (
                  <th key={j} className={num(j)}>
                    {["Mã", "Dự án", "Hợp đồng", "Thu", "Chi", "Chênh lệch", "Phải thu"][j]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.href}>
                  {cols.map((j) => (
                    <td key={j} className={num(j)} style={j ? undefined : { whiteSpace: "nowrap" }}>
                      {j > 1 ? mil(Number(row.cells[j] ?? 0)) : showCell(row.cells[j], "text")}
                    </td>
                  ))}
                </tr>
              ))}
              {rest.length > 0 && (
                <tr>
                  <td />
                  <td>{rest.length} dự án còn lại</td>
                  {cols.slice(2).map((j) => (
                    <td key={j} className="num">
                      {mil(rest.reduce((n, row) => n + Number(row.cells[j] ?? 0), 0))}
                    </td>
                  ))}
                </tr>
              )}
              {r.total && (
                <tr>
                  <th colSpan={2}>Tổng cộng</th>
                  {cols.slice(2).map((j) => (
                    <th key={j} className="num">
                      {mil(Number(r.total![j] ?? 0))}
                    </th>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div>
          <h2>Chỉ số kinh doanh</h2>
          <table>
            <tbody>
              {f.indicators.map((x) => (
                <tr key={x.label}>
                  <td>
                    <strong>{x.label}</strong>
                    <br />
                    {x.note}
                  </td>
                  <td className="num">
                    <strong>{x.value}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="pf-note">{FINANCE_NOTE}</p>
    </div>,
    document.body,
  );
}
