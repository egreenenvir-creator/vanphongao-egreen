"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { useMe } from "../AppShell";
import { api, fetcher, refresh, toast, toastError } from "../client";
import { useUrlState, useUrlUpdate } from "../hooks";
import { IconLink, IconPlus, IconSpark } from "../icons";
import { Avatar, Button, Chip, Drawer, Empty, Field, Loading, Modal, cx, inputCls, type Tone } from "../ui";
import { pronoun } from "./Dashboard";
import {
  APPROVAL_ACTION_TEXT,
  APPROVAL_STATUS,
  APPROVAL_TYPES,
  PEOPLE,
  type Approval,
  type ApprovalStatus,
  type ApprovalType,
} from "@/lib/types";
import { dueInfo, fmtDate, fmtDateTime, fmtMoney, longDate, relativeTime, todayISO } from "@/lib/time";

const KEY = "/api/approvals";

export const STATUS_TONE: Record<ApprovalStatus, Tone> = {
  pending: "amber",
  approved: "leaf",
  rejected: "rust",
  revise: "rust",
};

type Tab = "cho-duyet" | "da-trinh" | "tat-ca";

export default function ApprovalsView() {
  const me = useMe();
  const xung = pronoun(me.user.salutation);
  const { data: list } = useSWR<Approval[]>(KEY, fetcher, { refreshInterval: 20000 });
  const [tab, setTab] = useState<Tab>("cho-duyet");
  const [openId, setOpenId] = useUrlState("mo");
  const [createParam, setCreateParam] = useUrlState("tao");
  const creating = createParam !== null;
  const updateUrl = useUrlUpdate();
  const setCreating = (v: boolean) =>
    v ? setCreateParam("1") : updateUrl({ tao: null, hopdong: null, ten: null, khach: null, tien: null });

  const groups = useMemo(() => {
    const all = list ?? [];
    return {
      "cho-duyet": all.filter((a) => a.approverId === me.user.id && a.status === "pending"),
      "da-trinh": all.filter((a) => a.submitterId === me.user.id),
      "tat-ca": all,
    } satisfies Record<Tab, Approval[]>;
  }, [list, me.user.id]);

  const shown = groups[tab];
  const open = list?.find((a) => a.id === openId) ?? null;
  const today = todayISO();

  const tabs: { id: Tab; label: string }[] = [
    { id: "cho-duyet", label: `Chờ ${xung} duyệt` },
    { id: "da-trinh", label: `${xung[0].toUpperCase() + xung.slice(1)} đã trình` },
    { id: "tat-ca", label: "Tất cả" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 border-b border-line" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cx(
                "-mb-px border-b-2 px-3 py-2 text-sm",
                tab === t.id ? "border-deep font-semibold text-deep" : "border-transparent text-ink-2 hover:text-ink",
              )}
            >
              {t.label}
              <span className="ml-1.5 text-xs text-muted">{groups[t.id].length}</span>
            </button>
          ))}
        </div>
        <Button variant="primary" icon={<IconPlus size={17} />} onClick={() => setCreating(true)}>
          Trình duyệt
        </Button>
      </div>

      {!list ? (
        <Loading rows={4} />
      ) : shown.length === 0 ? (
        <Empty
          title={
            tab === "cho-duyet"
              ? `Không có hồ sơ nào chờ ${xung} duyệt.`
              : tab === "da-trinh"
                ? `${xung[0].toUpperCase() + xung.slice(1)} chưa trình hồ sơ nào.`
                : "Chưa có hồ sơ trình duyệt."
          }
          text={`Trình báo giá, hợp đồng, đề nghị thanh toán cho ${me.other.title} duyệt, kèm đường dẫn tài liệu trên Google Drive hoặc OneDrive.`}
          action={
            <Button variant="primary" icon={<IconPlus size={17} />} onClick={() => setCreating(true)}>
              Trình hồ sơ
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-line-2 overflow-hidden rounded-xl border border-line bg-white">
          {shown.map((a) => {
            const due = a.dueDate && a.status === "pending" ? dueInfo(a.dueDate, today) : null;
            return (
              <li key={a.id}>
                <button
                  onClick={() => setOpenId(a.id)}
                  className="flex w-full flex-col gap-2 px-4 py-3 text-left hover:bg-water-2 sm:flex-row sm:items-center sm:gap-4"
                >
                  <span className="flex min-w-0 flex-1 items-start gap-3">
                    <Avatar person={PEOPLE[a.submitterId]} size={30} />
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-medium">{a.title}</span>
                      <span className="block truncate text-xs text-muted">
                        {a.code}, {APPROVAL_TYPES[a.type]}
                        {a.partner ? `, ${a.partner}` : ""}, trình {PEOPLE[a.approverId].title}{" "}
                        {relativeTime(a.createdAt)}
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2 pl-[42px] sm:pl-0">
                    {a.amount ? <span className="text-sm font-medium tabular-nums">{fmtMoney(a.amount)}</span> : null}
                    {due && <Chip tone={due.tone === "over" ? "rust" : "neutral"}>{due.text}</Chip>}
                    <Chip tone={STATUS_TONE[a.status]}>{APPROVAL_STATUS[a.status]}</Chip>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {creating && <ApprovalForm open onClose={() => setCreating(false)} />}
      {open && <ApprovalDetail key={open.id} item={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/* ---------------- Form trình duyệt (tạo mới / sửa để trình lại) ---------------- */

type FormState = {
  type: ApprovalType;
  title: string;
  partner: string;
  amount: string;
  link: string;
  description: string;
  dueDate: string;
};

function toForm(a?: Approval): FormState {
  return {
    type: a?.type ?? "bao_gia",
    title: a?.title ?? "",
    partner: a?.partner ?? "",
    amount: a?.amount ? new Intl.NumberFormat("vi-VN").format(a.amount) : "",
    link: a?.link ?? "",
    description: a?.description ?? "",
    dueDate: a?.dueDate ?? "",
  };
}

function ApprovalFields({ f, setF }: { f: FormState; setF: (f: FormState) => void }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Loại hồ sơ">
          <select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as ApprovalType })}>
            {Object.entries(APPROVAL_TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Cần duyệt trước ngày" hint={f.dueDate ? longDate(f.dueDate) : undefined}>
          <input type="date" className={inputCls} value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} />
        </Field>
      </div>
      <Field label="Tiêu đề">
        <input
          autoFocus
          className={inputCls}
          value={f.title}
          onChange={(e) => setF({ ...f, title: e.target.value })}
          placeholder="Ví dụ: Báo giá hoá chất PAC, Polymer tháng 1/2027"
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Khách hàng, đối tác">
          <input className={inputCls} value={f.partner} onChange={(e) => setF({ ...f, partner: e.target.value })} />
        </Field>
        <Field label="Số tiền (đồng)">
          <input
            inputMode="numeric"
            className={inputCls}
            value={f.amount}
            onChange={(e) => {
              const digits = e.target.value.replace(/[^\d]/g, "");
              setF({ ...f, amount: digits ? new Intl.NumberFormat("vi-VN").format(Number(digits)) : "" });
            }}
            placeholder="0"
          />
        </Field>
      </div>
      <Field label="Đường dẫn tài liệu" hint="Dán link Google Drive, OneDrive hoặc SharePoint của file cần duyệt.">
        <input
          type="url"
          className={inputCls}
          value={f.link}
          onChange={(e) => setF({ ...f, link: e.target.value })}
          placeholder="https://"
        />
      </Field>
      <Field label="Nội dung trình" hint="Tóm tắt điều cần duyệt, căn cứ, điểm cần lưu ý.">
        <textarea rows={4} className={inputCls} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </Field>
    </div>
  );
}

function ApprovalForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useMe();
  // Mở từ mục Khách hàng & hợp đồng thì điền sẵn theo báo giá
  const params = useSearchParams();
  const dealId = params.get("hopdong");
  const [f, setF] = useState<FormState>(() => {
    const blank = toForm();
    if (!dealId) return blank;
    const amount = Number(params.get("tien"));
    return {
      ...blank,
      title: `Báo giá: ${params.get("ten") ?? ""}`,
      partner: params.get("khach") ?? "",
      amount: amount ? new Intl.NumberFormat("vi-VN").format(amount) : "",
    };
  });
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(KEY, { method: "POST", body: { ...f, approverId: me.other.id, dealId: dealId ?? undefined } });
      toast(`Đã trình ${me.other.title} duyệt`);
      refresh(KEY, "/api/deals");
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Trình ${me.other.title} duyệt`}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" type="submit" form="create-approval" busy={busy} disabled={!f.title.trim()}>
            {busy ? "Đang gửi" : "Trình duyệt"}
          </Button>
        </>
      }
    >
      <form id="create-approval" onSubmit={submit}>
        <div className="mb-4 flex items-center gap-2.5 rounded-lg bg-water-2 px-3 py-2">
          <Avatar person={me.other} size={26} />
          <span className="text-sm">
            Người duyệt: <strong className="font-semibold">{me.other.name}</strong>, {me.other.title}
          </span>
        </div>
        <ApprovalFields f={f} setF={setF} />
      </form>
    </Modal>
  );
}

/* ---------------- Chi tiết hồ sơ ---------------- */

function ApprovalDetail({ item, onClose }: { item: Approval; onClose: () => void }) {
  const me = useMe();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState<FormState>(toForm(item));
  const [acting, setActing] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const busy = acting !== null;
  const isApprover = item.approverId === me.user.id;
  const isSubmitter = item.submitterId === me.user.id;

  async function act(action: string, extra: Record<string, unknown> = {}, msg?: string) {
    setActing(action);
    try {
      await api(`/api/approvals/${item.id}`, { method: "PATCH", body: { action, note, ...extra } });
      if (msg) toast(msg);
      setNote("");
      setEditing(false);
      setRejecting(false);
      refresh(KEY);
    } catch (e) {
      toastError(e);
    } finally {
      setActing(null);
    }
  }

  async function withdraw() {
    if (!confirm(`Rút hồ sơ ${item.code}? Hồ sơ sẽ bị xoá khỏi danh sách.`)) return;
    try {
      await api(`/api/approvals/${item.id}`, { method: "DELETE" });
      toast("Đã rút hồ sơ");
      refresh(KEY);
      onClose();
    } catch (e) {
      toastError(e);
    }
  }

  function askAI() {
    const prompt =
      `Phân tích hồ sơ trình duyệt ${item.code} (${APPROVAL_TYPES[item.type]}): "${item.title}"` +
      `${item.partner ? `, đối tác ${item.partner}` : ""}${item.amount ? `, số tiền ${fmtMoney(item.amount)}` : ""}.` +
      `${item.description ? ` Nội dung trình: ${item.description}.` : ""}` +
      ` Nêu các điểm cần kiểm tra trước khi duyệt và gợi ý ý kiến phê duyệt.`;
    router.push(`/tro-ly-ai?hoi=${encodeURIComponent(prompt)}`);
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">{item.code}</span>
            <Chip tone={STATUS_TONE[item.status]}>{APPROVAL_STATUS[item.status]}</Chip>
          </div>
          <h2 className="mt-1 text-lg leading-snug font-semibold">{item.title}</h2>
        </div>
      }
      footer={
        <>
          <Button variant="ghost" icon={<IconSpark size={16} />} onClick={askAI} className="mr-auto">
            Hỏi trợ lý AI
          </Button>
          {isSubmitter && (item.status === "pending" || item.status === "revise") && (
            <Button variant="quiet-danger" onClick={withdraw}>
              Rút hồ sơ
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {editing ? (
          <div className="space-y-4">
            <ApprovalFields f={f} setF={setF} />
            <Field label="Ghi chú khi trình lại">
              <textarea rows={2} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setEditing(false)}>Huỷ</Button>
              <Button
                variant="primary"
                busy={acting === "resubmit"}
                disabled={busy || !f.title.trim()}
                onClick={() => act("resubmit", { fields: f }, `Đã trình lại ${me.other.title}`)}
              >
                Trình lại
              </Button>
            </div>
          </div>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <Info label="Loại hồ sơ">{APPROVAL_TYPES[item.type]}</Info>
              <Info label="Số tiền">{item.amount ? fmtMoney(item.amount) : "—"}</Info>
              <Info label="Khách hàng, đối tác">{item.partner || "—"}</Info>
              <Info label="Cần duyệt trước">{item.dueDate ? fmtDate(item.dueDate) : "—"}</Info>
              <Info label="Người trình">{PEOPLE[item.submitterId].name}</Info>
              <Info label="Người duyệt">{PEOPLE[item.approverId].name}</Info>
            </dl>
            {item.link && (
              <a
                href={item.link}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium text-deep-3 hover:bg-water-2"
              >
                <IconLink size={16} /> Mở tài liệu đính kèm
              </a>
            )}
            {item.description && (
              <div>
                <p className="mb-1 text-[13px] font-medium text-ink-2">Nội dung trình</p>
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{item.description}</p>
              </div>
            )}
          </>
        )}

        {isApprover && item.status === "pending" && (
          <div className="rounded-xl border border-amber/30 bg-amber-bg/60 p-3.5">
            <p className="mb-2 text-sm font-semibold">Ý kiến phê duyệt</p>
            <textarea
              rows={3}
              className={inputCls}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Bắt buộc khi từ chối hoặc yêu cầu bổ sung"
            />
            {rejecting ? (
              <div className="mt-3">
                <p className="mb-2 text-sm font-medium">Bạn chắc chắn muốn từ chối hồ sơ này?</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="danger"
                    busy={acting === "reject"}
                    onClick={() => act("reject", {}, `Đã từ chối ${item.code}`)}
                  >
                    Đúng, từ chối
                  </Button>
                  <Button disabled={busy} onClick={() => setRejecting(false)}>
                    Quay lại
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  busy={acting === "approve"}
                  disabled={busy}
                  onClick={() => act("approve", {}, `Đã duyệt ${item.code}`)}
                >
                  Duyệt
                </Button>
                <Button
                  busy={acting === "revise"}
                  disabled={busy}
                  onClick={() => act("revise", {}, "Đã yêu cầu bổ sung")}
                >
                  Yêu cầu bổ sung
                </Button>
                <Button
                  variant="danger"
                  disabled={busy || !note.trim()}
                  title={note.trim() ? undefined : "Ghi lý do trước khi từ chối"}
                  onClick={() => setRejecting(true)}
                >
                  Từ chối
                </Button>
              </div>
            )}
          </div>
        )}

        {isSubmitter && item.status === "revise" && !editing && (
          <div className="rounded-xl border border-rust/25 bg-rust-bg/60 p-3.5">
            <p className="text-sm font-semibold">{PEOPLE[item.approverId].title} yêu cầu bổ sung</p>
            {item.decisionNote && <p className="mt-1 text-sm whitespace-pre-wrap">{item.decisionNote}</p>}
            <Button variant="primary" className="mt-3" onClick={() => setEditing(true)}>
              Sửa và trình lại
            </Button>
          </div>
        )}

        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-2">Quá trình xử lý</p>
          <ol className="relative space-y-3 border-l border-line pl-4">
            {item.history.map((h, i) => (
              <li key={i} className="relative">
                <span
                  className={cx(
                    "absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-white",
                    h.action === "approve"
                      ? "bg-leaf"
                      : h.action === "reject" || h.action === "revise"
                        ? "bg-rust"
                        : "bg-deep-3",
                  )}
                />
                <p className="text-sm">
                  <strong className="font-medium">{PEOPLE[h.by].title}</strong>{" "}
                  {APPROVAL_ACTION_TEXT[h.action].toLowerCase()}
                  <span className="ml-1.5 text-xs text-muted">{fmtDateTime(h.at)}</span>
                </p>
                {h.note && <p className="mt-0.5 text-sm whitespace-pre-wrap text-ink-2">{h.note}</p>}
              </li>
            ))}
          </ol>
        </div>

        {!(isApprover && item.status === "pending") && !editing && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (note.trim()) void act("comment", {}, "Đã thêm ghi chú");
            }}
            className="flex gap-2"
          >
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Thêm ghi chú vào hồ sơ…"
              className={inputCls}
            />
            <Button type="submit" busy={busy} disabled={!note.trim()}>
              Ghi
            </Button>
          </form>
        )}
      </div>
    </Drawer>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  );
}
