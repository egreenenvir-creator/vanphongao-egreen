import writeExcelFile, { type Cell, type Row } from "write-excel-file/browser";
import type { CellValue, Column, Report } from "@/lib/reports";

type Sheet = Omit<Report, "id">;

const HEAD = "#0A7040";
const BAND = "#F1F8EA";
const LINE = { borderColor: "#B9CBB0", borderStyle: "thin" } as const;

/** Số và ngày ghi đúng kiểu của Excel để còn cộng, lọc, sắp xếp được */
function cell(v: CellValue, c: Column, extra: object = {}): Cell {
  const base = { ...LINE, ...extra };
  if (v === undefined || v === "") return { value: "", ...base };
  if (c.kind === "date") return { value: new Date(`${v}T00:00:00Z`), type: Date, format: "dd/mm/yyyy", ...base };
  if (typeof v === "number") {
    if (c.kind === "pct") return { value: v / 100, type: Number, format: "0%", ...base };
    return { value: v, type: Number, format: "#,##0", ...base };
  }
  return { value: v, type: String, wrap: c.width > 24, ...base };
}

function sheet(r: Sheet, when: string): Row[] {
  return [
    [{ value: r.title, fontWeight: "bold", fontSize: 15, textColor: "#045837" }],
    [when],
    [],
    ...r.summary.map((s): Row => [s.label, null, cell(s.value, { label: "", kind: s.kind, width: 0 }, { fontWeight: "bold" })]),
    [],
    r.columns.map((c): Cell => ({ value: c.label, fontWeight: "bold", textColor: "#FFFFFF", backgroundColor: HEAD, wrap: true, ...LINE })),
    ...r.rows.map((row) =>
      r.columns.map((c, i) => cell(row.cells[i], c, row.bad === i ? { textColor: "#B5432A", fontWeight: "bold" } : {})),
    ),
    ...(r.total ? [r.columns.map((c, i) => cell(r.total![i], c, { fontWeight: "bold", backgroundColor: BAND }))] : []),
    [],
    [r.note],
  ];
}

export async function exportReports(list: { name: string; report: Sheet; when: string }[], file: string): Promise<void> {
  await writeExcelFile(
    list.map(({ name, report, when }) => ({
      data: sheet(report, when),
      sheet: name,
      columns: report.columns.map((c) => ({ width: c.width })),
      orientation: "landscape" as const,
    })),
    { fontFamily: "Calibri", fontSize: 11 },
  ).toFile(file);
}
