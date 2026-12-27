"use client";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import useSWR from "swr";
import { useMe } from "../AppShell";
import { fetcher, toast, toastError } from "../client";
import { useUrlState } from "../hooks";
import { LogoFull } from "../Logo";
import { Button, Empty, Loading, cx, inputBase } from "../ui";
import { COMPARE, buildFinance, financeSheets, type CompareTo } from "@/lib/finance";
import { REPORT_NAMES, buildReport, showCell, type Column, type Report, type ReportId } from "@/lib/reports";
import { addDays, fmtDate, fmtMoney, todayISO } from "@/lib/time";
import type { Deal, Project, Task } from "@/lib/types";
import FinanceView, { PrintFinance } from "./Finance";

const IDS = Object.keys(REPORT_NAMES) as ReportId[];

type Preset = "thang" | "thang-truoc" | "quy" | "quy-truoc" | "nam" | "nam-truoc" | "tuy-chon";
const PRESETS: Record<Preset, string> = {
  thang: "Tháng này",
  "thang-truoc": "Tháng trước",
  quy: "Quý này",
  "quy-truoc": "Quý trước",
  nam: "Năm nay",
  "nam-truoc": "Năm trước",
  "tuy-chon": "Chọn ngày",
};

function range(preset: Preset, today: string): { from: string; to: string } {
  const [y, m] = today.split("-").map(Number);
  const first = (month: number) => new Date(Date.UTC(y, month - 1, 1)).toISOString().slice(0, 10);
  const span = (a: number, b: number) => ({ from: first(a), to: addDays(first(b), -1) });
  if (preset === "thang-truoc") return span(m - 1, m);
  if (preset === "nam") return span(1, 13);
  if (preset === "nam-truoc") return span(-11, 1);
  if (preset === "quy" || preset === "quy-truoc") {
    const q = Math.floor((m - 1) / 3) * 3 + (preset === "quy" ? 1 : -2);
    return span(q, q + 3);
  }
  return span(m, m + 1);
}

const right = (c: Column) => c.kind === "num" || c.kind === "pct" || c.kind === "money";

export default function ReportsView() {
  const { data: tasks } = useSWR<Task[]>("/api/tasks", fetcher);
  const { data: projects } = useSWR<Project[]>("/api/projects", fetcher);
  const { data: deals } = useSWR<Deal[]>("/api/deals", fetcher);
  const [tab, setTab] = useUrlState("xem");
  const id = IDS.find((x) => x === tab) ?? "tien-do";
  const today = todayISO();
  const [preset, setPreset] = useState<Preset>("thang");
  const [custom, setCustom] = useState(() => range("thang", today));
  const { from, to } = preset === "tuy-chon" ? custom : range(preset, today);
  const [compare, setCompare] = useState<CompareTo>("ky-truoc");
  const [busy, setBusy] = useState(false);

  const reports = useMemo(
    () => tasks && projects && deals && IDS.map((x) => buildReport(x, { tasks, projects, deals }, from, x === "thu-chi" && from <= today && to > today ? today : to, today)),
    [tasks, projects, deals, from, to, today],
  );
  const finance = useMemo(
    () => projects && deals && buildFinance({ projects, deals }, from, to, today, compare),
    [projects, deals, from, to, today, compare],
  );
  if (!reports || !finance) return <Loading rows={5} />;
  const r = reports.find((x) => x.id === id)!;
  const money = r.id === "thu-chi";
  // Kỳ chưa hết thì báo cáo tài chính chỉ tính đến hôm nay
  const end = (x: Report) => (x.id === "thu-chi" ? finance.now.to : to);
  const when = (x: Report) => (x.period ? `Từ ${fmtDate(from)} đến ${fmtDate(end(x))}` : `Tính đến ${fmtDate(today)}`);

  async function excel() {
    setBusy(true);
    try {
      const { exportReports } = await import("./reports-excel");
      const fin = financeSheets(finance!).map((x) => ({ ...x, when: `Từ ${fmtDate(finance!.now.from)} đến ${fmtDate(finance!.now.to)}` }));
      const rest = reports!.map((x) => ({ name: x.id === "thu-chi" ? x.title : REPORT_NAMES[x.id], report: x, when: when(x) }));
      // Báo cáo đang xem nằm ở trang tính đầu tiên
      const all = money ? [...fin, ...rest.reverse()] : [...rest, ...fin];
      await exportReports(all, `bao-cao-egreen-${today}.xlsx`);
      toast("Đã tạo file Excel gồm tất cả báo cáo");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="scroll-thin -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="flex gap-1 border-b border-line" role="tablist" aria-label="Loại báo cáo">
            {IDS.map((x) => (
              <button
                key={x}
                role="tab"
                aria-selected={x === id}
                onClick={() => setTab(x)}
                className={cx(
                  "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap",
                  x === id ? "border-deep font-semibold text-deep" : "border-transparent text-ink-2 hover:text-ink",
                )}
              >
                {REPORT_NAMES[x]}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => window.print()}>In, lưu PDF</Button>
          <Button variant="primary" busy={busy} onClick={excel}>
            Xuất Excel
          </Button>
        </div>
      </div>

      <div className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2">
        {r.period && (
          <>
            <select
              aria-label="Kỳ báo cáo"
              value={preset}
              onChange={(e) => {
                setCustom({ from, to });
                setPreset(e.target.value as Preset);
              }}
              className={cx(inputBase, "h-10 py-0 text-sm")}
            >
              {Object.entries(PRESETS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            {preset === "tuy-chon" && (
              <>
                <input
                  type="date"
                  aria-label="Từ ngày"
                  value={from}
                  max={to}
                  onChange={(e) => e.target.value && setCustom({ from: e.target.value, to: e.target.value > to ? e.target.value : to })}
                  className={cx(inputBase, "h-10 py-0 text-sm")}
                />
                <input
                  type="date"
                  aria-label="Đến ngày"
                  value={to}
                  min={from}
                  onChange={(e) => e.target.value && setCustom({ from: e.target.value < from ? e.target.value : from, to: e.target.value })}
                  className={cx(inputBase, "h-10 py-0 text-sm")}
                />
              </>
            )}
          </>
        )}
        {money && (
          <select
            aria-label="Kỳ so sánh"
            value={compare}
            onChange={(e) => setCompare(e.target.value as CompareTo)}
            className={cx(inputBase, "h-10 py-0 text-sm")}
          >
            {Object.entries(COMPARE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        )}
        <p className="text-sm text-muted">{when(r)}</p>
      </div>

      {money ? (
        <FinanceView f={finance} />
      ) : (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-2xl bg-water px-5 py-4 sm:flex sm:flex-wrap sm:gap-x-12">
          {r.summary.map((s) => (
            <div key={s.label}>
              <dt className="text-[13px] text-ink-2">{s.label}</dt>
              <dd className={cx("text-[17px] font-bold tracking-tight whitespace-nowrap sm:text-2xl", s.bad ? "text-rust" : "text-deep-2")}>
                {s.kind === "money" ? fmtMoney(s.value) : showCell(s.value, s.kind)}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {money && <h2 className="pt-1 text-[17px] font-bold text-deep-2">{r.title}</h2>}
      {r.rows.length === 0 ? <Empty title={r.empty} /> : <Table r={r} />}
      <p className="text-[13px] text-muted">{r.note}</p>
      {money ? <PrintFinance f={finance} r={r} /> : <PrintReport r={r} when={when(r)} />}
    </div>
  );
}

function Table({ r }: { r: Report }) {
  const main = r.columns.findIndex((c) => c.width > 30);
  return (
    <div className="scroll-thin overflow-x-auto rounded-xl border border-line bg-white">
      <table className="w-full text-sm">
        <thead className="bg-water-2 text-left text-xs text-ink-2">
          <tr>
            {r.columns.map((c) => (
              <th key={c.label} className={cx("px-3 py-2.5 font-medium whitespace-nowrap", right(c) && "text-right")}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line-2">
          {r.rows.map((row, i) => (
            <tr key={row.href ?? i} className="hover:bg-water-2">
              {r.columns.map((c, j) => (
                <td
                  key={c.label}
                  className={cx(
                    "px-3 py-2.5 align-top",
                    right(c) && "text-right tabular-nums",
                    c.width > 24 ? "min-w-44" : "whitespace-nowrap",
                    row.bad === j && "font-semibold text-rust",
                  )}
                >
                  {j === main && row.href ? (
                    <Link href={row.href} className="font-medium hover:underline">
                      {row.cells[j]}
                    </Link>
                  ) : (
                    showCell(row.cells[j], c.kind)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {r.total && (
          <tfoot>
            <tr className="border-t border-line bg-water-2 font-semibold">
              {r.columns.map((c, j) => (
                <td key={c.label} className={cx("px-3 py-2.5 whitespace-nowrap", right(c) && "text-right tabular-nums")}>
                  {showCell(r.total![j], c.kind)}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function PrintReport({ r, when }: { r: Report; when: string }) {
  const me = useMe();
  return createPortal(
    <div className="print-root print-wide">
      <LogoFull className="h-auto w-[52mm]" />
      <h1>{r.title}</h1>
      <p>
        {when}. Người lập: {me.user.name}, ngày {fmtDate(todayISO())}
      </p>
      <p>
        {r.summary.map((s) => `${s.label}: ${s.kind === "money" ? fmtMoney(s.value) : showCell(s.value, s.kind)}`).join(". ")}
      </p>
      <table>
        <thead>
          <tr>
            {r.columns.map((c) => (
              <th key={c.label} className={right(c) ? "num" : undefined}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {r.rows.map((row, i) => (
            <tr key={row.href ?? i}>
              {r.columns.map((c, j) => (
                <td key={c.label} className={right(c) ? "num" : undefined} style={c.width > 24 ? undefined : { whiteSpace: "nowrap" }}>
                  {showCell(row.cells[j], c.kind)}
                </td>
              ))}
            </tr>
          ))}
          {r.total && (
            <tr>
              {r.columns.map((c, j) => (
                <th key={c.label} className={right(c) ? "num" : undefined}>
                  {showCell(r.total![j], c.kind)}
                </th>
              ))}
            </tr>
          )}
        </tbody>
      </table>
      <p>{r.note}</p>
    </div>,
    document.body,
  );
}
