"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useSWR from "swr";
import { useMe } from "../AppShell";
import { api, fetcher, refresh, toast, toastError } from "../client";
import { useUrlUpdate } from "../hooks";
import { useSearchParams } from "next/navigation";
import { IconArrowLeft, IconCheck, IconPlus, IconTrash, IconX } from "../icons";
import { LogoFull } from "../Logo";
import { Button, Empty, Field, Loading, cx, inputCls } from "../ui";
import {
  CALC_KINDS,
  CHEM_COLS,
  CHEM_FIELDS,
  CHEM_MAX,
  PUMP_FIELDS,
  TANK_FIELDS,
  calcChem,
  calcDefaults,
  calcPump,
  calcTank,
  chemRows,
  type CalcData,
  type CalcKind,
  type FieldGroup,
  type Result,
} from "@/lib/calc";
import { COLS, ROWS, cellId, colName, createSheet, quoteSheet, usedRange } from "@/lib/sheet";
import { PEOPLE, type Calc, type Project } from "@/lib/types";
import { fmtDate, relativeTime, todayISO } from "@/lib/time";

const KEY = "/api/calcs";
const KINDS = Object.keys(CALC_KINDS) as CalcKind[];
const FIELDS: Record<Exclude<CalcKind, "bang_tinh">, FieldGroup[]> = { be: TANK_FIELDS, hoa_chat: CHEM_FIELDS, bom_khi: PUMP_FIELDS };
const RUN: Record<Exclude<CalcKind, "bang_tinh">, (d: CalcData) => Result> = { be: calcTank, hoa_chat: calcChem, bom_khi: calcPump };

export default function ToolsView() {
  const { data: calcs } = useSWR<Calc[]>(KEY, fetcher);
  const { data: projects } = useSWR<Project[]>("/api/projects", fetcher);
  const params = useSearchParams();
  const update = useUrlUpdate();
  const openId = params.get("mo");
  const kind = params.get("cu") as CalcKind | null;

  if (!calcs || !projects) return <Loading rows={5} />;
  const saved = calcs.find((c) => c.id === openId);
  const back = () => update({ mo: null, cu: null });
  if (saved) return <Editor key={saved.id} kind={saved.kind} saved={saved} projects={projects} onBack={back} />;
  if (kind && KINDS.includes(kind)) return <Editor key={kind} kind={kind} projects={projects} onBack={back} />;

  return (
    <div className="space-y-7">
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {KINDS.map((k) => (
          <li key={k}>
            <button
              onClick={() => update({ cu: k, mo: null })}
              className="group flex h-full w-full flex-col items-start rounded-2xl border border-line bg-white p-5 text-left transition-colors hover:border-deep hover:bg-water-2"
            >
              <KindArt kind={k} />
              <span className="mt-4 text-[17px] leading-snug font-bold text-deep-2">{CALC_KINDS[k].name}</span>
              <span className="mt-1 text-sm text-ink-2">{CALC_KINDS[k].desc}</span>
            </button>
          </li>
        ))}
      </ul>

      <section>
        <h2 className="mb-3 text-lg font-bold text-deep-2">Bản tính đã lưu</h2>
        {!calcs.length ? (
          <Empty title="Chưa có bản tính nào." text="Mở một công cụ ở trên, nhập số liệu rồi bấm Lưu. Bản tính có thể gắn vào dự án để mở lại sau." />
        ) : (
          <ul className="divide-y divide-line-2 overflow-hidden rounded-xl border border-line bg-white">
            {calcs.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => update({ mo: c.id, cu: null })}
                  className="grid w-full grid-cols-1 gap-x-6 gap-y-1 px-4 py-3.5 text-left hover:bg-water-2 md:grid-cols-[minmax(0,1fr)_190px_170px] md:items-center"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{c.name}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {projects.find((p) => p.id === c.projectId)?.name ?? "Chưa gắn dự án"}
                    </span>
                  </span>
                  <span className="text-sm text-ink-2">{CALC_KINDS[c.kind].name}</span>
                  <span className="text-[13px] text-muted">
                    {PEOPLE[c.creatorId].title}, {relativeTime(c.updatedAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ---------------- Khung chung: tên, dự án, lưu, in ---------------- */

function Editor({ kind, saved, projects, onBack }: { kind: CalcKind; saved?: Calc; projects: Project[]; onBack: () => void }) {
  const me = useMe();
  const update = useUrlUpdate();
  const { mutate } = useSWR<Calc[]>(KEY, fetcher);
  // Bảng tính đã lưu chỉ giữ ô có dữ liệu; các công cụ khác bù hệ số mặc định nếu thiếu
  const [data, setData] = useState<CalcData>(() => saved?.data ?? calcDefaults(kind));
  const [name, setName] = useState(saved?.name ?? "");
  const [projectId, setProjectId] = useState(saved?.projectId ?? "");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const project = projects.find((p) => p.id === projectId);

  const change = (patch: CalcData) => {
    setData((d) => ({ ...d, ...patch }));
    setDirty(true);
  };

  async function save() {
    if (!name.trim()) {
      nameRef.current?.focus();
      return toast("Đặt tên cho bản tính trước khi lưu.", "error");
    }
    setBusy(true);
    try {
      const body = { kind, name, projectId, data };
      const c = await api<Calc>(saved ? `${KEY}/${saved.id}` : KEY, { method: saved ? "PATCH" : "POST", body });
      await mutate((list) => [c, ...(list ?? []).filter((x) => x.id !== c.id)], { revalidate: false });
      refresh();
      setDirty(false);
      toast("Đã lưu bản tính.");
      if (!saved) update({ mo: c.id, cu: null });
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!saved || !confirm(`Xoá bản tính "${saved.name}"? Không khôi phục được.`)) return;
    try {
      await api(`${KEY}/${saved.id}`, { method: "DELETE" });
      onBack();
      refresh(KEY);
      toast("Đã xoá bản tính.");
    } catch (e) {
      toastError(e);
    }
  }

  const result = useMemo(() => (kind === "bang_tinh" ? null : RUN[kind](data)), [kind, data]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          onClick={() => (!dirty || confirm("Có thay đổi chưa lưu. Vẫn quay lại?")) && onBack()}
          className="-ml-2 inline-flex h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-deep hover:bg-water-2"
        >
          <IconArrowLeft size={18} /> Tất cả công cụ
        </button>
        <h2 className="w-full text-xl font-bold text-deep-2 sm:w-auto">{CALC_KINDS[kind].name}</h2>
      </div>

      <div className="grid gap-3 rounded-2xl border border-line bg-white p-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] md:items-end sm:p-5">
        <Field label="Tên bản tính">
          <input
            ref={nameRef}
            value={name}
            maxLength={200}
            onChange={(e) => (setName(e.target.value), setDirty(true))}
            placeholder="Ví dụ: Trạm xử lý 100 m³/ngày"
            className={inputCls}
          />
        </Field>
        <Field label="Dự án">
          <select value={projectId} onChange={(e) => (setProjectId(e.target.value), setDirty(true))} className={cx(inputCls, "h-[42px]")}>
            <option value="">Chưa gắn dự án</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" busy={busy} disabled={!!saved && !dirty} onClick={save}>
            {saved && !dirty ? "Đã lưu" : "Lưu"}
          </Button>
          <Button onClick={() => window.print()} disabled={!!result?.errors.length}>
            In, lưu PDF
          </Button>
          {saved?.creatorId === me.user.id && (
            <Button variant="danger" onClick={remove} aria-label="Xoá bản tính" icon={<IconTrash size={17} />} />
          )}
        </div>
      </div>

      {kind === "bang_tinh" ? (
        <SheetEditor data={data} onChange={change} onReplace={(d) => (setData(d), setDirty(true))} name={name} />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="space-y-4">
            <Inputs groups={FIELDS[kind]} data={data} onChange={change} />
            {kind === "hoa_chat" && <ChemTable data={data} onChange={change} />}
            <p className="text-[13px] text-muted">Dấu phẩy là số lẻ, dấu chấm ngăn hàng nghìn: 2,5 và 1.500.</p>
          </div>
          <Results result={result!} />
        </div>
      )}

      <Print>
        <PrintHead title={CALC_KINDS[kind].name} name={name} project={project} />
        {kind === "bang_tinh" ? <PrintSheet data={data} /> : <PrintCalc kind={kind} data={data} result={result!} />}
      </Print>
    </div>
  );
}

/* ---------------- Nhập số liệu ---------------- */

function Inputs({ groups, data, onChange }: { groups: FieldGroup[]; data: CalcData; onChange: (p: CalcData) => void }) {
  return groups.map((g) => {
    const body = (
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 min-[420px]:grid-cols-2">
        {g.fields.map((d) => (
          <label key={d.key} className="flex flex-col justify-end">
            <span className="mb-1 text-[13px] leading-snug font-medium text-ink-2">{d.label}</span>
            <span className="relative block">
              <input
                inputMode="decimal"
                value={data[d.key] ?? d.def}
                onChange={(e) => onChange({ [d.key]: e.target.value })}
                className={inputCls}
                style={d.unit ? { paddingRight: `${d.unit.length * 0.5 + 1.4}rem` } : undefined}
              />
              {d.unit && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-muted">{d.unit}</span>}
            </span>
          </label>
        ))}
      </div>
    );
    return g.advanced ? (
      <details key={g.title} className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <summary className="cursor-pointer text-[15px] font-semibold">
          {g.title} <span className="font-normal text-muted">(mở để xem và chỉnh)</span>
        </summary>
        <div className="mt-4">{body}</div>
      </details>
    ) : (
      <section key={g.title} className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <h3 className="mb-3 text-[15px] font-semibold">{g.title}</h3>
        {body}
      </section>
    );
  });
}

function ChemTable({ data, onChange }: { data: CalcData; onChange: (p: CalcData) => void }) {
  const n = chemRows(data);
  function removeRow(i: number) {
    const patch: CalcData = { rows: String(n - 1) };
    for (let r = i; r < n; r++) for (const c of CHEM_COLS) patch[`c${r}_${c.key}`] = r + 1 < n ? (data[`c${r + 1}_${c.key}`] ?? "") : "";
    onChange(patch);
  }
  return (
    <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <h3 className="mb-1 text-[15px] font-semibold">Hoá chất sử dụng</h3>
      <ul className="divide-y divide-line-2">
        {Array.from({ length: n }, (_, i) => {
          const name = data[`c${i}_ten`] || `hoá chất ${i + 1}`;
          return (
            <li key={i} className="py-3.5">
              <div className="flex gap-2">
                <input
                  value={data[`c${i}_ten`] ?? ""}
                  onChange={(e) => onChange({ [`c${i}_ten`]: e.target.value })}
                  aria-label={`Tên hoá chất ${i + 1}`}
                  placeholder="Tên hoá chất"
                  className={cx(inputCls, "font-medium")}
                />
                {n > 1 && (
                  <Button variant="ghost" aria-label={`Bỏ ${name}`} icon={<IconX size={17} />} className="px-3" onClick={() => removeRow(i)} />
                )}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
                {CHEM_COLS.slice(1).map((c) => (
                  <label key={c.key}>
                    <span className="mb-1 block text-xs text-ink-2">
                      {c.label}, {"unit" in c && c.unit}
                    </span>
                    <input
                      inputMode="decimal"
                      value={data[`c${i}_${c.key}`] ?? ""}
                      onChange={(e) => onChange({ [`c${i}_${c.key}`]: e.target.value })}
                      placeholder={c.key === "gia" ? "Chưa có" : undefined}
                      className={inputCls}
                    />
                  </label>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      {n < CHEM_MAX && (
        <Button icon={<IconPlus size={17} />} onClick={() => onChange({ rows: String(n + 1), [`c${n}_tinh`]: "100", [`c${n}_pha`]: "10" })}>
          Thêm hoá chất
        </Button>
      )}
    </section>
  );
}

/* ---------------- Kết quả ---------------- */

function Results({ result }: { result: Result }) {
  if (result.errors.length) {
    return (
      <section className="rounded-2xl border border-rust/25 bg-rust-bg p-4 sm:p-5" role="status">
        <h3 className="font-semibold text-rust">Cần chỉnh số liệu để tính</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          {result.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section aria-label="Kết quả" className="overflow-hidden rounded-2xl border border-line bg-white">
      {result.sections.map((s) => (
        <div key={s.title} className="border-b border-line px-4 py-4 last:border-b-0 sm:px-5">
          <h3 className="mb-1.5 text-[17px] font-bold text-deep-2">{s.title}</h3>
          <dl>
            {s.rows.map((r) => (
              <div key={r.label} className="flex items-baseline justify-between gap-4 py-1.5">
                <dt className="min-w-0 text-sm">
                  {r.label}
                  {r.formula && <span className="block text-xs text-muted">{r.formula}</span>}
                </dt>
                <dd className={cx("shrink-0 text-right", r.main ? "text-lg font-bold text-deep-2" : "text-[15px] font-medium")}>
                  {r.value} <span className="text-[13px] font-normal text-ink-2">{r.unit}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      {result.checks.length > 0 && (
        <div className="bg-water-2 px-4 py-4 sm:px-5">
          <h3 className="mb-2 text-[15px] font-semibold">Kiểm tra</h3>
          <ul className="space-y-1.5 text-sm">
            {result.checks.map((c) => (
              <li key={c.text} className={cx("flex gap-2", !c.ok && "font-medium text-amber")}>
                <span className="mt-0.5 shrink-0">{c.ok ? <IconCheck size={16} /> : <span className="grid size-4 place-items-center font-bold">!</span>}</span>
                {c.text}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="px-4 py-3 text-[13px] text-muted sm:px-5">Kết quả tính sơ bộ, kỹ sư phụ trách cần kiểm tra trước khi dùng cho thiết kế.</p>
    </section>
  );
}

/* ---------------- Bảng tính ---------------- */

function SheetEditor({
  data,
  onChange,
  onReplace,
  name,
}: {
  data: CalcData;
  onChange: (p: CalcData) => void;
  onReplace: (d: CalcData) => void;
  name: string;
}) {
  const [active, setActive] = useState("A1");
  const [editing, setEditing] = useState(false);
  const sheet = useMemo(() => createSheet(data), [data]);
  const grid = useRef<HTMLTableElement>(null);

  function focus(r: number, c: number) {
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return;
    const el = grid.current?.querySelector<HTMLInputElement>(`[data-cell="${cellId(r, c)}"]`);
    el?.focus();
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) {
    if (e.key === "Enter") {
      e.preventDefault();
      focus(r + (e.shiftKey ? -1 : 1), c);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      focus(r + (e.key === "ArrowDown" ? 1 : -1), c);
    } else if (!editing && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      focus(r, c + (e.key === "ArrowRight" ? 1 : -1));
    } else if (e.key === "F2") {
      e.preventDefault();
      setEditing(true);
      e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length);
    }
  }

  /** Dán một vùng chép từ Excel hoặc Google Sheets */
  function onPaste(e: React.ClipboardEvent, r0: number, c0: number) {
    const t = e.clipboardData.getData("text/plain").replace(/\r/g, "").replace(/\n$/, "");
    if (editing && !/[\t\n]/.test(t)) return;
    e.preventDefault();
    const patch: CalcData = {};
    let lost = false;
    t.split("\n").forEach((line, i) =>
      line.split("\t").forEach((v, j) => {
        if (r0 + i < ROWS && c0 + j < COLS) patch[cellId(r0 + i, c0 + j)] = v.trim().slice(0, 300);
        else if (v.trim()) lost = true;
      }),
    );
    onChange(patch);
    if (lost) toast(`Bảng chỉ có ${ROWS} hàng và ${COLS} cột nên phần dư chưa được dán.`, "error");
  }

  function download() {
    const { rows, cols } = usedRange(data);
    const lines = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => {
        const s = sheet.show(cellId(r, c));
        // Số bỏ dấu ngăn nghìn để Excel hiểu; chữ bắt đầu bằng ký tự công thức thì thêm dấu nháy
        const t = s.num ? s.text.replaceAll(".", "") : /^[=+\-@]/.test(s.text) ? `'${s.text}` : s.text;
        return `"${t.replaceAll('"', '""')}"`;
      }).join(";"),
    );
    const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name.trim().replace(/[\\/:*?"<>|]/g, "-") || "bang-tinh"}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const empty = usedRange(data).rows === 0;
  function template() {
    if (!empty && !confirm("Thay nội dung đang có bằng mẫu bảng khối lượng?")) return;
    onReplace(quoteSheet());
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={template}>Dùng mẫu bảng khối lượng</Button>
        <Button onClick={download} disabled={empty}>
          Tải file cho Excel
        </Button>
      </div>
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <label className="flex items-center gap-3 border-b border-line bg-water-2 px-3 py-2">
          <span className="w-9 text-center text-sm font-semibold text-deep-2">{active}</span>
          <input
            value={data[active] ?? ""}
            onChange={(e) => onChange({ [active]: e.target.value })}
            aria-label={`Nội dung ô ${active}`}
            placeholder="Nhập số, chữ hoặc công thức, ví dụ =SUM(E2:E9)*1,1"
            className={cx(inputCls, "h-10 py-0")}
          />
        </label>
        <div className="scroll-thin max-h-[62vh] overflow-auto">
          <table ref={grid} className="border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className="sticky top-0 left-0 z-20 w-10 min-w-10 border-r border-b border-line bg-menu" />
                {Array.from({ length: COLS }, (_, c) => (
                  <th
                    key={c}
                    className={cx("sticky top-0 z-10 h-8 border-r border-b border-line bg-menu text-[13px] font-semibold", c === 0 ? "min-w-52" : "min-w-30")}
                  >
                    {colName(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: ROWS }, (_, r) => (
                <tr key={r}>
                  <th className="sticky left-0 z-10 border-r border-b border-line bg-menu text-[13px] font-medium">{r + 1}</th>
                  {Array.from({ length: COLS }, (_, c) => {
                    const id = cellId(r, c);
                    const on = active === id;
                    const s = sheet.show(id);
                    return (
                      <td key={c} className="border-r border-b border-line-2 p-0">
                        <input
                          data-cell={id}
                          aria-label={`Ô ${id}`}
                          value={on && editing ? (data[id] ?? "") : s.text}
                          onFocus={(e) => {
                            setActive(id);
                            setEditing(false);
                            e.currentTarget.select();
                          }}
                          onBlur={() => setEditing(false)}
                          onDoubleClick={() => setEditing(true)}
                          onChange={(e) => {
                            // Ô đang hiện kết quả chứ không phải công thức, nên lần gõ đầu thay cả ô như Excel
                            const typed = (e.nativeEvent as InputEvent).data ?? "";
                            onChange({ [id]: editing ? e.target.value : typed });
                            setEditing(true);
                          }}
                          onKeyDown={(e) => onKey(e, r, c)}
                          onPaste={(e) => onPaste(e, r, c)}
                          title={s.error ? ERRORS[s.text] : undefined}
                          className={cx(
                            "h-9 w-full bg-transparent px-2 outline-none focus:bg-water-2 focus:ring-2 focus:ring-deep focus:ring-inset",
                            s.num && !(on && editing) && "text-right",
                            s.error && "font-medium text-rust",
                            r === 0 && "font-semibold",
                          )}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <details className="text-sm text-ink-2">
        <summary className="cursor-pointer font-medium">Cách viết công thức</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Bắt đầu bằng dấu bằng, ví dụ =C2*D2 hoặc =SUM(E2:E9).</li>
          <li>Ngăn các tham số bằng dấu chấm phẩy: =ROUND(E10*1,1;0), =IF(A1&gt;5;10;20).</li>
          <li>Có sẵn SUM, AVERAGE, MIN, MAX, COUNT, ROUND, ROUNDUP, ROUNDDOWN, IF, ABS, SQRT, POWER, EXP, LN, LOG10, PI.</li>
          <li>Nhấp đúp hoặc bấm F2 để sửa ô đang có. Dán được cả vùng chép từ Excel.</li>
        </ul>
      </details>
    </div>
  );
}

const ERRORS: Record<string, string> = {
  "#LỖI": "Công thức viết chưa đúng",
  "#VÒNG": "Các ô tham chiếu vòng quanh nhau",
  "#CHIA0": "Phép chia cho 0",
  "#CHỮ": "Ô chứa chữ nên không tính được",
  "#TÊN?": "Không có hàm hoặc tên này",
  "#Ô?": "Ô nằm ngoài bảng",
  "#SỐ": "Kết quả không phải là số",
};

/* ---------------- Bản in ---------------- */

/** Đặt ngoài khung app; chỉ hiện khi in (xem @media print trong globals.css) */
function Print({ children }: { children: React.ReactNode }) {
  return createPortal(<div className="print-root">{children}</div>, document.body);
}

function PrintHead({ title, name, project }: { title: string; name: string; project?: Project }) {
  const me = useMe();
  return (
    <header>
      <LogoFull className="h-auto w-[52mm]" />
      <h1>{name.trim() || title}</h1>
      <p>
        {title}
        {project && <>. Dự án: {project.name}</>}
        <br />
        Người lập: {me.user.name}, ngày {fmtDate(todayISO())}
      </p>
    </header>
  );
}

function PrintCalc({ kind, data, result }: { kind: Exclude<CalcKind, "bang_tinh">; data: CalcData; result: Result }) {
  const fields = FIELDS[kind].flatMap((g) => g.fields);
  const pairs = fields.flatMap((_, i) => (i % 2 ? [] : [fields.slice(i, i + 2)]));
  return (
    <>
      <h2>Số liệu tính toán</h2>
      <table>
        <tbody>
          {pairs.map((pair) => (
            <tr key={pair[0].key}>
              {pair.map((d) => (
                <Fragment key={d.key}>
                  <td>{d.label}</td>
                  <td className="num">
                    {data[d.key] ?? d.def} {d.unit}
                  </td>
                </Fragment>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {kind === "hoa_chat" && (
        <table>
          <thead>
            <tr>
              {CHEM_COLS.map((c) => (
                <th key={c.key}>
                  {c.label}
                  {"unit" in c && ` (${c.unit})`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: chemRows(data) }, (_, i) => (
              <tr key={i}>
                {CHEM_COLS.map((c) => (
                  <td key={c.key} className={c.key === "ten" ? undefined : "num"}>
                    {data[`c${i}_${c.key}`]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2>Kết quả</h2>
      <table>
        {result.sections.map((s) => (
          <tbody key={s.title}>
            <tr>
              <th colSpan={3}>{s.title}</th>
            </tr>
            {s.rows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td>{r.formula}</td>
                <td className="num">
                  <strong>{r.value}</strong> {r.unit}
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      {result.checks.length > 0 && (
        <>
          <h2>Kiểm tra</h2>
          <ul>
            {result.checks.map((c) => (
              <li key={c.text}>
                {c.ok ? "Đạt: " : "Cần xem lại: "}
                {c.text}
              </li>
            ))}
          </ul>
        </>
      )}
      <p>Kết quả tính sơ bộ, kỹ sư phụ trách cần kiểm tra trước khi dùng cho thiết kế.</p>
    </>
  );
}

function PrintSheet({ data }: { data: CalcData }) {
  const { rows, cols } = usedRange(data);
  const sheet = createSheet(data);
  return (
    <table>
      <tbody>
        {Array.from({ length: rows }, (_, r) => (
          <tr key={r}>
            {Array.from({ length: cols }, (_, c) => {
              const s = sheet.show(cellId(r, c));
              return r === 0 ? <th key={c}>{s.text}</th> : <td key={c} className={s.num ? "num" : undefined}>{s.text}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ---------------- Hình minh hoạ từng công cụ ---------------- */

function KindArt({ kind }: { kind: CalcKind }) {
  return (
    <svg viewBox="0 0 120 56" className="h-14 w-[120px]" fill="none" stroke="var(--color-deep)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === "be" && (
        <>
          <path d="M3 24h32v29H3zM43 30h32v23H43zM83 36h32v17H83z" fill="#c5e3a8" stroke="none" />
          <path d="M3 12v41h32V12M43 18v35h32V18M83 24v29h32V24M35 19h8M75 25h8" />
          <path d="M52 47v.01M59 42v.01M66 47v.01M59 50v.01" strokeWidth={3.5} />
        </>
      )}
      {kind === "hoa_chat" && (
        <>
          <path d="M12 30h32v23H12z" fill="#c5e3a8" stroke="none" />
          <path d="M12 14v39h32V14M28 4v32M20 36h16M44 46h20v-16" />
          <circle cx="64" cy="22" r="8" fill="#fff" />
          <path d="M72 22h20v8M92 38v.01M92 46v.01" />
        </>
      )}
      {kind === "bom_khi" && (
        <>
          <circle cx="26" cy="34" r="17" fill="#c5e3a8" />
          <path d="M26 34c0-7 3-11 8-12M26 34c6 3 11 3 14-1M26 34c-6 4-8 8-6 13M26 34c-7 0-11-2-13-7M43 26h26v18h40" />
          <path d="M80 36v-4M90 36v-8M100 36v-4" />
        </>
      )}
      {kind === "bang_tinh" && (
        <>
          <path d="M8 6h84v12H8z" fill="#c5e3a8" stroke="none" />
          <path d="M8 6h84v46H8zM8 18h84M8 29.500h84M8 41h84M36 6v46M64 6v46" />
        </>
      )}
    </svg>
  );
}
