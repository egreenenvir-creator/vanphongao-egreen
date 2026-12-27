"use client";

import Link from "next/link";
import { IconCheck, IconPlus, IconTrash } from "../icons";
import { Button, Chip, cx, inputCls, type Tone } from "../ui";
import { Block } from "./Clients";
import { fmtNum, parseNum } from "@/lib/calc";
import { ITEM_STATUS, acceptedTotal, itemAmount, quoteProgress, signBlock, templateName } from "@/lib/deals";
import { TEMPLATES } from "@/lib/projects";
import { digits, fmtMoney } from "@/lib/time";
import type { Approval, Deal, DealItemStatus, Project } from "@/lib/types";

const TONE: Record<DealItemStatus, Tone> = { pending: "amber", accepted: "leaf", declined: "neutral" };

/** Số hạng mục đã chốt trong hợp đồng mà chưa mở dự án */
export function toOpen(d: Deal, projects: Project[]): number {
  if (d.stage !== "signed") return 0;
  return (d.items ?? []).filter((x) => x.status === "accepted" && !projects.some((p) => p.id === x.projectId)).length;
}

/* ---------------- Các bước báo giá ---------------- */

export function QuoteSteps({
  deal,
  approval,
  projects,
  busy,
  onSteps,
}: {
  deal: Deal;
  approval?: Approval;
  projects: Project[];
  busy: boolean;
  onSteps: (steps: string[]) => void;
}) {
  const { steps, next, done } = quoteProgress(deal, approval, projects);
  const mine = deal.steps ?? [];
  return (
    <Block title="Quy trình báo giá" action={<span className="text-[13px] text-muted">{`${done}/${steps.length} bước`}</span>}>
      <ol className="overflow-hidden rounded-xl border border-line py-1.5">
        {steps.map((s, i) => {
          const isNext = s.id === next?.id;
          const mark = (
            <span
              className={cx(
                "grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold",
                s.done ? "border-deep bg-deep text-white" : isNext ? "border-deep text-deep" : "border-line text-muted",
              )}
            >
              {s.done ? <IconCheck size={14} /> : i + 1}
            </span>
          );
          const label = <span className={cx("min-w-0 flex-1", isNext ? "font-semibold text-deep-2" : s.done ? "text-ink-2" : "text-ink")}>{s.title}</span>;
          const row = "flex w-full items-center gap-3 px-3.5 py-1.5 text-left text-sm";
          return (
            <li key={s.id} className={cx(isNext && "bg-water-2")}>
              {s.manual ? (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={s.done}
                  disabled={busy}
                  onClick={() => onSteps(s.done ? mine.filter((x) => x !== s.id) : [...mine, s.id])}
                  className={cx(row, "min-h-10 hover:bg-water-2")}
                >
                  {mark}
                  {label}
                  <span className="text-[13px] text-deep">{s.done ? "Bỏ đánh dấu" : "Đánh dấu xong"}</span>
                </button>
              ) : (
                <div className={cx(row, "min-h-10")}>
                  {mark}
                  {label}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </Block>
  );
}

/* ---------------- Danh sách hạng mục ---------------- */

export function DealItems({
  deal,
  projects,
  clientName,
  busy,
  onDecide,
  onEdit,
}: {
  deal: Deal;
  projects: Project[];
  clientName: string;
  busy: boolean;
  onDecide: (d: Record<string, DealItemStatus>) => void;
  onEdit: () => void;
}) {
  const items = deal.items ?? [];
  const sent = deal.stage === "sent";
  const signed = deal.stage === "signed";
  if (!items.length) {
    if (signed || deal.stage === "lost") return null;
    return (
      <Block title="Hạng mục báo giá">
        <p className="text-sm text-muted">Chưa chia hạng mục. Khách có thể chốt từng hạng mục khi báo giá được chia ra.</p>
        <Button className="mt-2.5" icon={<IconPlus size={16} />} onClick={onEdit}>
          Thêm hạng mục
        </Button>
      </Block>
    );
  }
  const waiting = items.filter((x) => x.status === "pending");
  const block = signBlock(deal);
  return (
    <Block
      title="Hạng mục báo giá"
      action={
        sent && waiting.length > 1 ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onDecide(Object.fromEntries(waiting.map((x) => [x.id, "accepted" as const])))}
            className="text-sm text-deep hover:underline"
          >
            Khách chốt hết phần còn lại
          </button>
        ) : undefined
      }
    >
      <ul className="divide-y divide-line-2 overflow-hidden rounded-xl border border-line">
        {items.map((x) => {
          const project = projects.find((p) => p.id === x.projectId);
          const off = x.status === "declined";
          const params = new URLSearchParams({ tao: "1", hopdong: deal.id, hangmuc: x.id, mau: x.templateId ?? "", ten: x.name, khach: clientName });
          return (
            <li key={x.id} className="px-3.5 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={cx("text-sm font-medium", off && "text-muted line-through")}>{x.name}</p>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {fmtNum(x.qty)} {x.unit} × {fmtMoney(x.price)}
                    {templateName(x.templateId) && <span className="block">Quy trình: {templateName(x.templateId)}</span>}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className={cx("text-sm font-semibold", off && "text-muted")}>{fmtMoney(itemAmount(x))}</p>
                  {(deal.stage === "lost" || (signed && off)) && (
                    <Chip tone={TONE[x.status]} className="mt-1">
                      {ITEM_STATUS[x.status]}
                    </Chip>
                  )}
                </div>
              </div>
              {sent && (
                <div role="radiogroup" aria-label={`Khách trả lời: ${x.name}`} className="mt-2.5 grid grid-cols-3 gap-1 rounded-lg border border-line p-0.5">
                  {(Object.keys(ITEM_STATUS) as DealItemStatus[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={x.status === s}
                      disabled={busy}
                      onClick={() => x.status !== s && onDecide({ [x.id]: s })}
                      className={cx(
                        "min-h-9 rounded-md px-1 text-[13px]",
                        x.status === s ? (s === "accepted" ? "bg-deep font-semibold text-white" : "bg-water font-semibold text-deep-2") : "text-ink-2 hover:bg-water-2",
                      )}
                    >
                      {ITEM_STATUS[s]}
                    </button>
                  ))}
                </div>
              )}
              {signed && !off && (
                <div className="mt-2">
                  {project ? (
                    <Link href={`/du-an?mo=${project.id}`} className="text-sm text-deep hover:underline">
                      Xem dự án {project.code}
                    </Link>
                  ) : (
                    <Link href={`/du-an?${params}`} className="btn btn-secondary h-10 px-3.5 text-sm">
                      Mở dự án
                    </Link>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {sent && (
        <p className="mt-2 text-sm text-ink-2">
          Khách đã chốt <span className="font-semibold text-ink">{fmtMoney(acceptedTotal(deal))}</span>. {block ?? "Đủ điều kiện ký hợp đồng."}
        </p>
      )}
    </Block>
  );
}

/* ---------------- Nhập hạng mục ---------------- */

export interface ItemDraft {
  id?: string;
  name: string;
  templateId: string;
  unit: string;
  qty: string;
  price: string;
}

const blank: ItemDraft = { name: "", templateId: "", unit: "", qty: "1", price: "" };

export function itemDrafts(deal?: Deal): ItemDraft[] {
  if (deal?.items?.length) {
    return deal.items.map((x) => ({
      id: x.id,
      name: x.name,
      templateId: x.templateId ?? "",
      unit: x.unit ?? "",
      qty: fmtNum(x.qty, 3),
      price: digits(String(x.price)),
    }));
  }
  // Báo giá cũ chỉ có một con số thì chuyển thành một hạng mục
  return [deal?.value ? { ...blank, name: deal.title, price: digits(String(deal.value)) } : blank];
}

const draftAmount = (x: ItemDraft) => {
  const n = parseNum(x.qty || "1") * Number(x.price.replace(/\D/g, ""));
  return Number.isFinite(n) ? Math.round(n) : 0;
};

export function ItemEditor({ items, onChange }: { items: ItemDraft[]; onChange: (v: ItemDraft[]) => void }) {
  const set = (i: number, v: Partial<ItemDraft>) => onChange(items.map((x, j) => (j === i ? { ...x, ...v } : x)));
  return (
    <fieldset>
      <legend className="mb-2 text-[15px] font-semibold">Hạng mục báo giá</legend>
      <div className="space-y-3">
        {items.map((x, i) => (
          <div key={x.id ?? `moi-${i}`} className="space-y-2 rounded-xl bg-water-2 p-3">
            <div className="flex gap-2">
              <input
                aria-label={`Tên hạng mục ${i + 1}`}
                placeholder="Tên hạng mục, ví dụ: Giấy phép môi trường"
                className={inputCls}
                value={x.name}
                onChange={(e) => set(i, { name: e.target.value })}
              />
              {items.length > 1 && (
                <button
                  type="button"
                  aria-label={`Bỏ hạng mục ${i + 1}`}
                  onClick={() => onChange(items.filter((_, j) => j !== i))}
                  className="grid w-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-white hover:text-rust"
                >
                  <IconTrash size={17} />
                </button>
              )}
            </div>
            <select
              aria-label={`Quy trình của hạng mục ${i + 1}`}
              className={inputCls}
              value={x.templateId}
              onChange={(e) => {
                const t = TEMPLATES.find((y) => y.id === e.target.value);
                set(i, { templateId: e.target.value, name: x.name || (t?.name ?? "") });
              }}
            >
              <option value="">Chưa có quy trình mẫu</option>
              {TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  Quy trình: {t.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-[1fr_1fr_1.6fr] gap-2">
              <input aria-label={`Số lượng ${i + 1}`} inputMode="decimal" placeholder="SL" className={inputCls} value={x.qty} onChange={(e) => set(i, { qty: e.target.value })} />
              <input aria-label={`Đơn vị ${i + 1}`} placeholder="Đơn vị" className={inputCls} value={x.unit} onChange={(e) => set(i, { unit: e.target.value })} />
              <input
                aria-label={`Đơn giá ${i + 1}`}
                inputMode="numeric"
                placeholder="Đơn giá (đồng)"
                className={inputCls}
                value={x.price}
                onChange={(e) => set(i, { price: digits(e.target.value) })}
              />
            </div>
            <p className="text-right text-[13px] text-ink-2">Thành tiền {fmtMoney(draftAmount(x))}</p>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-3">
        <button type="button" onClick={() => onChange([...items, blank])} className="text-sm text-deep hover:underline">
          Thêm hạng mục
        </button>
        <p className="font-semibold">Tổng {fmtMoney(items.reduce((n, x) => n + draftAmount(x), 0))}</p>
      </div>
    </fieldset>
  );
}
