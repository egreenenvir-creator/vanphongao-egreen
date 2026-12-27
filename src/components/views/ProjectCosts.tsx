"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "../client";
import { IconTrash } from "../icons";
import { Button, Field, Modal, cx, inputCls } from "../ui";
import { contractValue, costTotal } from "@/lib/projects";
import { COST_KINDS, type Cost, type CostKind, type Deal, type Project } from "@/lib/types";
import { digits, fmtDate, fmtMoney, todayISO } from "@/lib/time";

type Save = (body: Record<string, unknown>, msg?: string) => Promise<boolean>;

const SHOWN = 4;

/** Chi phí của dự án so với dự toán và giá trị hợp đồng */
export default function ProjectCosts({ project, onSave }: { project: Project; onSave: Save }) {
  const { data: deals } = useSWR<Deal[]>("/api/deals", fetcher);
  const [open, setOpen] = useState<Cost | "new" | null>(null);
  const [budgeting, setBudgeting] = useState(false);
  const [all, setAll] = useState(false);

  const costs = [...(project.costs ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const spent = costTotal(project);
  const value = contractValue(project, deals ?? []);
  const { budget } = project;
  const used = budget ? Math.round((spent / budget) * 100) : 0;
  const shown = all ? costs : costs.slice(0, SHOWN);

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-[15px] font-semibold">Chi phí</h3>
        <button onClick={() => setOpen("new")} className="text-sm text-deep-3 hover:underline">
          Ghi khoản chi
        </button>
      </div>
      <div className="rounded-xl border border-line bg-white">
        <div className="space-y-3 px-4 py-3.5">
          <div>
            <p className="text-lg font-semibold">{fmtMoney(spent)}</p>
            <p className="flex justify-between gap-2 text-[13px] text-muted">
              <span>{budget ? `đã chi ${used}% của dự toán ${fmtMoney(budget)}` : "đã chi"}</span>
              <button onClick={() => setBudgeting(true)} className="shrink-0 text-deep-3 hover:underline">
                {budget ? "Sửa" : "Đặt dự toán"}
              </button>
            </p>
            {budget ? (
              <span className="mt-2 block h-2 overflow-hidden rounded-full bg-line-2">
                <span
                  className={cx("bar-fill block h-full rounded-full", used > 100 ? "bg-rust" : used >= 90 ? "bg-amber" : "bg-sprout")}
                  style={{ width: `${Math.min(100, used)}%` }}
                />
              </span>
            ) : null}
            {budget && spent > budget ? (
              <p className="mt-1.5 text-[13px] text-rust">Vượt dự toán {fmtMoney(spent - budget)}</p>
            ) : null}
          </div>
          {value > 0 && (
            <dl className="space-y-1 border-t border-line-2 pt-3 text-[13px]">
              <Line label="Giá trị hợp đồng">{fmtMoney(value)}</Line>
              <Line label="Còn lại sau khi trừ đã chi" bad={value < spent}>
                {fmtMoney(value - spent)}
              </Line>
              {budget ? (
                <Line label="Lãi dự kiến theo dự toán" bad={value < budget}>
                  {fmtMoney(value - budget)}
                </Line>
              ) : null}
            </dl>
          )}
        </div>
        {costs.length > 0 && (
          <ul className="divide-y divide-line-2 border-t border-line-2">
            {shown.map((c) => (
              <li key={c.id} className="flex items-start gap-2 px-4 py-2.5">
                <button onClick={() => setOpen(c)} className="min-w-0 flex-1 text-left hover:underline">
                  <span className="block text-sm font-medium">{c.label}</span>
                  <span className="block text-xs text-muted">
                    {fmtDate(c.date)}, {COST_KINDS[c.kind].toLowerCase()}
                  </span>
                </button>
                <span className="text-right">
                  <span className="block text-sm whitespace-nowrap">{fmtMoney(c.amount)}</span>
                  {c.link && (
                    <a href={c.link} target="_blank" rel="noreferrer" className="text-xs text-deep-3 underline">
                      Chứng từ
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {costs.length > SHOWN && (
          <button onClick={() => setAll(!all)} className="w-full border-t border-line-2 px-4 py-2.5 text-sm text-deep-3 hover:bg-water-2">
            {all ? "Thu gọn" : `Xem cả ${costs.length} khoản chi`}
          </button>
        )}
      </div>
      {open && <CostForm project={project} cost={open === "new" ? undefined : open} onClose={() => setOpen(null)} onSave={onSave} />}
      {budgeting && <BudgetForm project={project} onClose={() => setBudgeting(false)} onSave={onSave} />}
    </section>
  );
}

function Line({ label, bad, children }: { label: string; bad?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={cx("font-semibold whitespace-nowrap", bad && "text-rust")}>{children}</dd>
    </div>
  );
}

function CostForm({ project, cost, onClose, onSave }: { project: Project; cost?: Cost; onClose: () => void; onSave: Save }) {
  const [f, setF] = useState({
    label: cost?.label ?? "",
    kind: cost?.kind ?? ("vat_tu" as CostKind),
    amount: cost ? digits(String(cost.amount)) : "",
    date: cost?.date ?? todayISO(),
    link: cost?.link ?? "",
  });
  const [busy, setBusy] = useState(false);
  const costs = project.costs ?? [];

  async function save(next: unknown[], msg: string) {
    setBusy(true);
    if (await onSave({ costs: next }, msg)) onClose();
    else setBusy(false);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={cost ? "Sửa khoản chi" : "Ghi khoản chi"}
      footer={
        <>
          {cost && (
            <Button
              variant="quiet-danger"
              icon={<IconTrash size={16} />}
              className="mr-auto"
              disabled={busy}
              onClick={() => {
                if (confirm(`Xoá khoản chi "${cost.label}"?`)) void save(costs.filter((c) => c.id !== cost.id), "Đã xoá khoản chi");
              }}
            >
              Xoá
            </Button>
          )}
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" type="submit" form="cost-form" busy={busy} disabled={!f.label.trim() || !f.amount}>
            Lưu
          </Button>
        </>
      }
    >
      <form
        id="cost-form"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save(cost ? costs.map((c) => (c.id === cost.id ? { ...f, id: c.id } : c)) : [...costs, f], "Đã lưu khoản chi");
        }}
      >
        <Field label="Nội dung chi">
          <input
            autoFocus
            className={inputCls}
            value={f.label}
            onChange={(e) => setF({ ...f, label: e.target.value })}
            placeholder="Ví dụ: Mua máy bơm chìm"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Số tiền (đồng)">
            <input inputMode="numeric" className={inputCls} value={f.amount} onChange={(e) => setF({ ...f, amount: digits(e.target.value) })} />
          </Field>
          <Field label="Ngày chi">
            <input type="date" required className={inputCls} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          </Field>
        </div>
        <Field label="Loại chi phí">
          <select className={inputCls} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as CostKind })}>
            {Object.entries(COST_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Đường dẫn hoá đơn, chứng từ" hint="Dán link ảnh hoặc file trên Google Drive, OneDrive. Có thể bổ sung sau.">
          <input type="url" className={inputCls} value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder="https://" />
        </Field>
      </form>
    </Modal>
  );
}

function BudgetForm({ project, onClose, onSave }: { project: Project; onClose: () => void; onSave: Save }) {
  const [v, setV] = useState(project.budget ? digits(String(project.budget)) : "");
  return (
    <Modal
      open
      onClose={onClose}
      title="Dự toán chi phí"
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" type="submit" form="budget-form">
            Lưu
          </Button>
        </>
      }
    >
      <form
        id="budget-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await onSave({ budget: v }, "Đã lưu dự toán")) onClose();
        }}
      >
        <Field label="Tổng chi phí dự kiến (đồng)" hint="App báo khi đã chi từ 90% dự toán. Để trống nếu không theo dõi.">
          <input autoFocus inputMode="numeric" className={inputCls} value={v} onChange={(e) => setV(digits(e.target.value))} />
        </Field>
      </form>
    </Modal>
  );
}
