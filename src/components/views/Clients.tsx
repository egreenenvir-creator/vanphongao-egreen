"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { api, fetcher, refresh, toast, toastError } from "../client";
import { useUrlState, useUrlUpdate } from "../hooks";
import { IconPlus, IconTrash } from "../icons";
import { Button, Chip, Drawer, Empty, Field, Loading, Modal, cx, inputBase, inputCls, type Tone } from "../ui";
import { useMe } from "../AppShell";
import { STATUS_TONE as APPROVAL_TONE } from "./Approvals";
import { shortMoney } from "./Overview";
import { DealItems, ItemEditor, QuoteSteps, itemDrafts, toOpen, type ItemDraft } from "./DealItems";
import { clientMoney, clientProjects, dealPaid } from "@/lib/clients";
import { dealProjectIds, overApproved, signBlock } from "@/lib/deals";
import {
  APPROVAL_STATUS,
  CLIENT_STATUS,
  DEAL_STAGE,
  DEAL_STAGE_ORDER,
  PROJECT_STATUS,
  type Approval,
  type Client,
  type ClientStatus,
  type Contact,
  type Deal,
  type DealStage,
  type OfficeDoc,
  type Project,
} from "@/lib/types";
import { fmtDate, fmtMoney, todayISO } from "@/lib/time";

const CLIENTS = "/api/clients";
const DEALS = "/api/deals";

const CLIENT_TONE: Record<ClientStatus, Tone> = { lead: "amber", active: "leaf", paused: "neutral" };
const STAGE_TONE: Record<DealStage, Tone> = { draft: "neutral", sent: "amber", signed: "leaf", lost: "rust" };

type Data = { clients: Client[]; deals: Deal[]; projects: Project[]; approvals: Approval[]; documents: OfficeDoc[] };

export default function ClientsView() {
  const { data: clients } = useSWR<Client[]>(CLIENTS, fetcher, { refreshInterval: 30000 });
  const { data: deals } = useSWR<Deal[]>(DEALS, fetcher, { refreshInterval: 30000 });
  const { data: projects } = useSWR<Project[]>("/api/projects", fetcher);
  const { data: approvals } = useSWR<Approval[]>("/api/approvals", fetcher);
  const { data: documents } = useSWR<OfficeDoc[]>("/api/documents", fetcher);
  const [tab, setTab] = useUrlState("xem");
  const [openId, setOpenId] = useUrlState("mo");
  const [dealId, setDealId] = useUrlState("hd");
  const [creating, setCreating] = useUrlState("tao");
  const [dealFor, setDealFor] = useState<string | null>(null);

  if (!clients || !deals || !projects || !approvals || !documents) return <Loading rows={6} />;
  const data: Data = { clients, deals, projects, approvals, documents };
  const onDeals = tab === "hop-dong";
  const client = clients.find((c) => c.id === openId);
  const deal = deals.find((d) => d.id === dealId);

  const signed = deals.filter((d) => d.stage === "signed");
  const total = signed.reduce((n, d) => n + (d.value ?? 0), 0);
  const paid = signed.reduce((n, d) => n + dealPaid(d, projects), 0);
  const waiting = deals.filter((d) => d.stage === "sent");

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-2xl border border-line bg-white p-4 sm:p-5 lg:grid-cols-4">
        <Figure label="Hợp đồng đã ký" value={shortMoney(total)} note={`${signed.length} hợp đồng`} />
        <Figure label="Đã thu" value={shortMoney(paid)} note={total ? `${Math.round((paid / total) * 100)}% giá trị` : ""} />
        <Figure label="Còn phải thu" value={shortMoney(Math.max(0, total - paid))} note="theo hợp đồng đã ký" />
        <Figure
          label="Báo giá chờ khách trả lời"
          value={shortMoney(waiting.reduce((n, d) => n + (d.value ?? 0), 0))}
          note={`${waiting.length} báo giá`}
        />
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 border-b border-line" role="tablist">
          {[
            { on: !onDeals, label: "Khách hàng", n: clients.length, go: () => setTab(null) },
            { on: onDeals, label: "Báo giá, hợp đồng", n: deals.length, go: () => setTab("hop-dong") },
          ].map((t) => (
            <button
              key={t.label}
              role="tab"
              aria-selected={t.on}
              onClick={t.go}
              className={cx(
                "-mb-px border-b-2 px-3 py-2 text-sm",
                t.on ? "border-deep font-semibold text-deep" : "border-transparent text-ink-2 hover:text-ink",
              )}
            >
              {t.label} <span className="ml-1 text-xs text-muted">{t.n}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setCreating("1")} icon={<IconPlus size={17} />}>
            Thêm khách
          </Button>
          <Button variant="primary" disabled={!clients.length} onClick={() => setDealFor("")} icon={<IconPlus size={17} />}>
            Lập báo giá
          </Button>
        </div>
      </div>

      {onDeals ? (
        <DealBoard data={data} onOpen={setDealId} />
      ) : (
        <ClientList data={data} onOpen={setOpenId} onCreate={() => setCreating("1")} />
      )}

      {creating !== null && <ClientForm onClose={() => setCreating(null)} />}
      {client && !deal && (
        <ClientDetail
          key={client.id}
          client={client}
          data={data}
          onClose={() => setOpenId(null)}
          onDeal={setDealId}
          onNewDeal={() => setDealFor(client.id)}
        />
      )}
      {deal && <DealDetail key={deal.id} deal={deal} data={data} onClose={() => setDealId(null)} />}
      {dealFor !== null && <DealForm clients={clients} clientId={dealFor} onClose={() => setDealFor(null)} />}
    </div>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd>
        <span className="block text-2xl font-bold tracking-tight text-deep-2">{value}</span>
        <span className="text-[13px] text-muted">{note}</span>
      </dd>
    </div>
  );
}

/* ---------------- Danh sách khách hàng ---------------- */

function ClientList({ data, onOpen, onCreate }: { data: Data; onOpen: (id: string) => void; onCreate: () => void }) {
  const [q, setQ] = useState("");
  if (!data.clients.length) {
    return (
      <Empty
        title="Chưa có khách hàng nào."
        text="Thêm khách hàng một lần, sau đó báo giá, hợp đồng, dự án và giấy phép của khách đều nằm chung một chỗ."
        action={
          <Button variant="primary" icon={<IconPlus size={17} />} onClick={onCreate}>
            Thêm khách hàng đầu tiên
          </Button>
        }
      />
    );
  }
  const term = q.trim().toLowerCase();
  const shown = data.clients.filter(
    (c) => !term || `${c.code} ${c.name} ${c.industry ?? ""} ${c.contacts.map((x) => x.name).join(" ")}`.toLowerCase().includes(term),
  );
  return (
    <div className="space-y-3">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Tìm tên khách, người liên hệ…"
        aria-label="Tìm khách hàng"
        className={cx(inputBase, "h-11 w-full py-0 text-sm md:max-w-sm")}
      />
      {!shown.length ? (
        <Empty title="Không có khách hàng nào khớp." />
      ) : (
        <ul className="divide-y divide-line-2 overflow-hidden rounded-xl border border-line bg-white">
          {shown.map((c) => {
            const m = clientMoney(c, data.deals, data.projects);
            const running = clientProjects(c, data.deals, data.projects).filter((p) => p.status === "active").length;
            const quoting = data.deals.filter((d) => d.clientId === c.id && (d.stage === "draft" || d.stage === "sent")).length;
            const work = [running && `${running} dự án đang làm`, quoting && `${quoting} báo giá đang mở`].filter(Boolean).join(", ");
            return (
              <li key={c.id}>
                <button
                  onClick={() => onOpen(c.id)}
                  className="grid w-full grid-cols-1 gap-x-6 gap-y-2 px-4 py-3.5 text-left hover:bg-water-2 md:grid-cols-[minmax(0,1fr)_220px_170px_92px] md:items-center"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{c.name}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {[c.code, c.industry, c.contacts[0]?.name].filter(Boolean).join(", ")}
                    </span>
                  </span>
                  <span className="text-[13px] text-ink-2">{work || "Chưa có việc đang mở"}</span>
                  <span className="text-sm md:text-right">
                    {m.signed ? (
                      <>
                        <span className="font-semibold">{m.owed ? `Còn ${shortMoney(m.owed)}` : "Đã thu đủ"}</span>
                        <span className="block text-[13px] text-muted">trên {shortMoney(m.signed)}</span>
                      </>
                    ) : (
                      <span className="text-[13px] text-muted">Chưa ký hợp đồng</span>
                    )}
                  </span>
                  <span className="md:text-right">
                    <Chip tone={CLIENT_TONE[c.status]}>{CLIENT_STATUS[c.status]}</Chip>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ---------------- Bảng báo giá, hợp đồng theo bước ---------------- */

function DealBoard({ data, onOpen }: { data: Data; onOpen: (id: string) => void }) {
  if (!data.deals.length) {
    return <Empty title="Chưa có báo giá nào." text="Bấm Lập báo giá để bắt đầu. Khi khách đồng ý, báo giá chuyển thành hợp đồng." />;
  }
  return (
    <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {DEAL_STAGE_ORDER.map((stage) => {
        const list = data.deals.filter((d) => d.stage === stage);
        const sum = list.reduce((n, d) => n + (d.value ?? 0), 0);
        return (
          <section key={stage} aria-label={DEAL_STAGE[stage]} className="rounded-2xl bg-water-2 p-3">
            <div className="flex items-baseline justify-between gap-2 px-1 pb-2.5">
              <h2 className="text-[15px] font-bold text-deep-2">
                {DEAL_STAGE[stage]} <span className="font-medium text-muted">{list.length}</span>
              </h2>
              {sum > 0 && <span className="text-[13px] text-ink-2">{shortMoney(sum)}</span>}
            </div>
            <ul className="space-y-2">
              {list.map((d) => {
                const appr = data.approvals.find((a) => a.id === d.approvalId);
                return (
                  <li key={d.id}>
                    <button
                      onClick={() => onOpen(d.id)}
                      className="w-full rounded-xl border border-line bg-white p-3 text-left transition-colors hover:border-deep"
                    >
                      <span className="block text-[15px] leading-snug font-medium">{d.title}</span>
                      <span className="mt-0.5 block truncate text-[13px] text-muted">
                        {data.clients.find((c) => c.id === d.clientId)?.name ?? "Khách đã xoá"}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{d.value ? shortMoney(d.value) : "Chưa có giá"}</span>
                        {stage === "sent" && (d.items?.length ?? 0) > 1 && (
                          <span className="text-[13px] text-ink-2">
                            Chốt {d.items!.filter((x) => x.status === "accepted").length}/{d.items!.length} hạng mục
                          </span>
                        )}
                        {stage === "signed" && toOpen(d, data.projects) > 0 && <Chip tone="amber">{toOpen(d, data.projects)} dự án chưa mở</Chip>}
                        {appr && stage !== "signed" && stage !== "lost" && (
                          <Chip tone={APPROVAL_TONE[appr.status]}>{APPROVAL_STATUS[appr.status]}</Chip>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
              {!list.length && <li className="px-1 pb-1 text-sm text-muted">Chưa có mục nào.</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/* ---------------- Chi tiết khách hàng ---------------- */

export function Block({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

const rowCls = "flex items-center gap-3 px-3.5 py-2.5 hover:bg-water-2";
const listCls = "divide-y divide-line-2 overflow-hidden rounded-xl border border-line";

function ClientDetail({
  client,
  data,
  onClose,
  onDeal,
  onNewDeal,
}: {
  client: Client;
  data: Data;
  onClose: () => void;
  onDeal: (id: string) => void;
  onNewDeal: () => void;
}) {
  const me = useMe();
  const [editing, setEditing] = useState(false);
  const deals = data.deals.filter((d) => d.clientId === client.id);
  const projects = clientProjects(client, data.deals, data.projects);
  const documents = data.documents.filter((d) => d.clientId === client.id);
  const m = clientMoney(client, data.deals, data.projects);

  async function remove() {
    if (!confirm(`Xoá khách hàng "${client.name}"?`)) return;
    try {
      await api(`${CLIENTS}/${client.id}`, { method: "DELETE" });
      toast("Đã xoá khách hàng");
      refresh(CLIENTS);
      onClose();
    } catch (e) {
      toastError(e);
    }
  }

  if (editing) return <ClientForm client={client} onClose={() => setEditing(false)} />;
  return (
    <Drawer
      open
      onClose={onClose}
      title={
        <>
          <p className="text-[13px] text-muted">{client.code}</p>
          <h2 className="text-lg leading-snug font-bold text-deep-2">{client.name}</h2>
          <div className="mt-1.5">
            <Chip tone={CLIENT_TONE[client.status]}>{CLIENT_STATUS[client.status]}</Chip>
          </div>
        </>
      }
      footer={
        <>
          {client.creatorId === me.user.id && (
            <Button variant="danger" icon={<IconTrash size={16} />} onClick={remove}>
              Xoá
            </Button>
          )}
          <Button onClick={() => setEditing(true)}>Sửa thông tin</Button>
          <Button variant="primary" onClick={onNewDeal}>
            Lập báo giá
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {m.signed > 0 && (
          <div className="rounded-xl bg-water-2 px-4 py-3.5">
            <p className="text-lg font-bold text-deep-2">{m.owed ? `Còn phải thu ${fmtMoney(m.owed)}` : "Đã thu đủ"}</p>
            <p className="text-[13px] text-ink-2">
              Đã thu {fmtMoney(m.paid)} trên {fmtMoney(m.signed)}
            </p>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full bg-deep" style={{ width: `${Math.min(100, (m.paid / m.signed) * 100)}%` }} />
            </div>
          </div>
        )}

        <Block title="Người liên hệ">
          {client.contacts.length ? (
            <ul className={listCls}>
              {client.contacts.map((c) => (
                <li key={c.id} className="px-3.5 py-2.5 text-sm">
                  <p className="font-medium">
                    {c.name}
                    {c.role && <span className="font-normal text-muted">, {c.role}</span>}
                  </p>
                  <p className="mt-0.5 flex flex-wrap gap-x-4 text-deep">
                    {c.phone && (
                      <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="hover:underline">
                        {c.phone}
                      </a>
                    )}
                    {c.email && (
                      <a href={`mailto:${c.email}`} className="break-all hover:underline">
                        {c.email}
                      </a>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Chưa có người liên hệ.</p>
          )}
        </Block>

        <Block title="Báo giá, hợp đồng">
          {deals.length ? (
            <ul className={listCls}>
              {deals.map((d) => (
                <li key={d.id}>
                  <button onClick={() => onDeal(d.id)} className={cx(rowCls, "w-full text-left")}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{d.title}</span>
                      <span className="text-[13px] text-muted">{fmtMoney(d.value) || "Chưa có giá"}</span>
                    </span>
                    <Chip tone={STAGE_TONE[d.stage]}>{DEAL_STAGE[d.stage]}</Chip>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Chưa có báo giá nào.</p>
          )}
        </Block>

        {projects.length > 0 && (
          <Block title="Dự án">
            <ul className={listCls}>
              {projects.map((p) => (
                <li key={p.id}>
                  <Link href={`/du-an?mo=${p.id}`} className={rowCls}>
                    <span className="min-w-0 flex-1 text-sm font-medium">{p.name}</span>
                    <Chip tone="water">{PROJECT_STATUS[p.status]}</Chip>
                  </Link>
                </li>
              ))}
            </ul>
          </Block>
        )}

        {documents.length > 0 && (
          <Block title="Tài liệu, giấy phép">
            <ul className={listCls}>
              {documents.map((d) => (
                <li key={d.id}>
                  <Link href={`/tai-lieu?mo=${d.id}`} className={rowCls}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{d.title}</span>
                      {d.expiresAt && <span className="text-[13px] text-muted">Hết hạn {fmtDate(d.expiresAt)}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Block>
        )}

        {(client.taxCode || client.address || client.note) && (
          <Block title="Thông tin khác">
            <div className="space-y-1 text-sm text-ink-2">
              {client.taxCode && <p>Mã số thuế: {client.taxCode}</p>}
              {client.address && <p>Địa chỉ: {client.address}</p>}
              {client.note && <p className="whitespace-pre-wrap">{client.note}</p>}
            </div>
          </Block>
        )}
      </div>
    </Drawer>
  );
}

/* ---------------- Chi tiết báo giá, hợp đồng ---------------- */

function DealDetail({ deal, data, onClose }: { deal: Deal; data: Data; onClose: () => void }) {
  const me = useMe();
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const client = data.clients.find((c) => c.id === deal.clientId);
  const items = deal.items ?? [];
  const project = data.projects.find((p) => p.id === deal.projectId);
  const running = dealProjectIds(deal).some((id) => data.projects.some((p) => p.id === id));
  const block = signBlock(deal);
  const appr = data.approvals.find((a) => a.id === deal.approvalId);
  const paid = dealPaid(deal, data.projects);

  async function save(body: Record<string, unknown>) {
    setBusy("save");
    try {
      await api(`${DEALS}/${deal.id}`, { method: "PATCH", body });
      await refresh(DEALS);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  }

  async function move(stage: DealStage) {
    setBusy(stage);
    try {
      await api(`${DEALS}/${deal.id}`, { method: "PATCH", body: { stage } });
      toast(`Đã chuyển sang ${DEAL_STAGE[stage].toLowerCase()}`);
      refresh(DEALS, CLIENTS);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!confirm(`Xoá "${deal.title}"?`)) return;
    try {
      await api(`${DEALS}/${deal.id}`, { method: "DELETE" });
      toast("Đã xoá báo giá");
      refresh(DEALS);
      onClose();
    } catch (e) {
      toastError(e);
    }
  }

  if (editing) return <DealForm clients={data.clients} deal={deal} clientId={deal.clientId} onClose={() => setEditing(false)} />;

  const params = new URLSearchParams({
    tao: "1",
    hopdong: deal.id,
    ten: deal.title,
    khach: client?.name ?? "",
    tien: String(deal.value ?? ""),
  });
  const approvalOpen = appr && appr.status !== "rejected";
  const over = overApproved(deal, appr);

  return (
    <Drawer
      open
      onClose={onClose}
      title={
        <>
          <p className="text-[13px] text-muted">
            {deal.code}
            {client && `, ${client.name}`}
          </p>
          <h2 className="text-lg leading-snug font-bold text-deep-2">{deal.title}</h2>
        </>
      }
      footer={
        <>
          {deal.creatorId === me.user.id && deal.stage !== "signed" && (
            <Button variant="danger" icon={<IconTrash size={16} />} onClick={remove}>
              Xoá
            </Button>
          )}
          <Button onClick={() => setEditing(true)}>Sửa</Button>
          {deal.stage === "draft" && (
            <Button variant="primary" busy={busy === "sent"} onClick={() => move("sent")}>
              Đã gửi khách
            </Button>
          )}
          {deal.stage === "sent" && (
            <>
              <Button busy={busy === "lost"} onClick={() => move("lost")}>
                Không thành
              </Button>
              <Button variant="primary" busy={busy === "signed"} disabled={!!block} title={block ?? undefined} onClick={() => move("signed")}>
                Đã ký hợp đồng
              </Button>
            </>
          )}
          {deal.stage === "lost" && (
            <Button busy={busy === "draft"} onClick={() => move("draft")}>
              Mở lại
            </Button>
          )}
          {deal.stage === "signed" && !running && (
            <Button busy={busy === "sent"} onClick={() => move("sent")}>
              Mở lại báo giá
            </Button>
          )}
          {deal.stage === "signed" && !items.length && !project && (
            <Link href={`/du-an?${params}`} className="btn btn-primary h-11 px-4 text-sm">
              Mở dự án
            </Link>
          )}
        </>
      }
    >
      <div className="space-y-6">
        <div>
          <p className="text-[28px] leading-tight font-bold tracking-tight text-deep-2">{fmtMoney(deal.value) || "Chưa có giá"}</p>
          <div className="mt-2">
            <Chip tone={STAGE_TONE[deal.stage]}>{DEAL_STAGE[deal.stage]}</Chip>
          </div>
          {deal.stage === "signed" && !!deal.value && (
            <p className="mt-2 text-sm text-ink-2">
              {running ? `Đã thu ${fmtMoney(paid) || "0 đ"}, còn ${fmtMoney(Math.max(0, deal.value - paid))}` : "Mở dự án để theo dõi các đợt thu tiền."}
            </p>
          )}
        </div>

        <QuoteSteps deal={deal} approval={appr} projects={data.projects} busy={!!busy} onSteps={(steps) => save({ steps })} />

        <DealItems
          deal={deal}
          projects={data.projects}
          clientName={client?.name ?? ""}
          busy={!!busy}
          onDecide={(decisions) => save({ decisions })}
          onEdit={() => setEditing(true)}
        />

        <Block title="Duyệt nội bộ">
          {appr ? (
            <Link href={`/trinh-ky?mo=${appr.id}`} className={cx(rowCls, "rounded-xl border border-line")}>
              <span className="min-w-0 flex-1 text-sm font-medium">{appr.code}</span>
              <Chip tone={APPROVAL_TONE[appr.status]}>{APPROVAL_STATUS[appr.status]}</Chip>
            </Link>
          ) : (
            <p className="text-sm text-muted">Chưa trình duyệt.</p>
          )}
          {over && <p className="mt-2 text-sm text-rust">Giá hiện cao hơn mức đã duyệt {fmtMoney(appr!.amount)}, nên trình duyệt lại.</p>}
          {(!approvalOpen || over) && !!deal.value && (deal.stage === "draft" || deal.stage === "sent") && (
            <Link href={`/trinh-ky?${params}`} className="btn btn-secondary mt-2.5 h-11 px-4 text-sm">
              Trình {me.other.title} duyệt
            </Link>
          )}
        </Block>

        {project && (
          <Block title="Dự án thực hiện">
            <Link href={`/du-an?mo=${project.id}`} className={cx(rowCls, "rounded-xl border border-line")}>
              <span className="min-w-0 flex-1 text-sm font-medium">{project.name}</span>
              <Chip tone="water">{PROJECT_STATUS[project.status]}</Chip>
            </Link>
          </Block>
        )}

        <Block title="Thông tin">
          <dl className="grid grid-cols-[120px_1fr] gap-y-2 text-sm">
            <dt className="text-muted">Lĩnh vực</dt>
            <dd>{deal.category}</dd>
            <dt className="text-muted">Ngày báo giá</dt>
            <dd>{fmtDate(deal.quoteDate) || "Chưa gửi"}</dd>
            <dt className="text-muted">Ngày ký</dt>
            <dd>{fmtDate(deal.signedAt) || "Chưa ký"}</dd>
            <dt className="text-muted">Hết hiệu lực</dt>
            <dd>{fmtDate(deal.endDate) || "Chưa đặt"}</dd>
            {deal.link && (
              <>
                <dt className="text-muted">Tài liệu</dt>
                <dd>
                  <a href={deal.link} target="_blank" rel="noreferrer" className="text-deep underline">
                    Mở tài liệu
                  </a>
                </dd>
              </>
            )}
          </dl>
          {deal.note && <p className="mt-3 text-sm whitespace-pre-wrap text-ink-2">{deal.note}</p>}
        </Block>
      </div>
    </Drawer>
  );
}

/* ---------------- Form ---------------- */

type ContactDraft = Partial<Contact> & { name: string };

function ClientForm({ client, onClose }: { client?: Client; onClose: () => void }) {
  const update = useUrlUpdate();
  const [f, setF] = useState({
    name: client?.name ?? "",
    status: client?.status ?? ("lead" as ClientStatus),
    industry: client?.industry ?? "",
    taxCode: client?.taxCode ?? "",
    address: client?.address ?? "",
    note: client?.note ?? "",
  });
  const [contacts, setContacts] = useState<ContactDraft[]>(client?.contacts.length ? client.contacts : [{ name: "" }]);
  const [busy, setBusy] = useState(false);
  const setContact = (i: number, v: Partial<ContactDraft>) => setContacts(contacts.map((c, j) => (j === i ? { ...c, ...v } : c)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { ...f, contacts };
      const saved = client
        ? await api<Client>(`${CLIENTS}/${client.id}`, { method: "PATCH", body })
        : await api<Client>(CLIENTS, { method: "POST", body });
      toast(client ? "Đã lưu khách hàng" : `Đã thêm ${saved.code}`);
      refresh(CLIENTS);
      if (client) onClose();
      else update({ tao: null, mo: saved.id });
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={client ? "Sửa khách hàng" : "Thêm khách hàng"}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" type="submit" form="client-form" busy={busy} disabled={!f.name.trim()}>
            {client ? "Lưu" : "Thêm khách hàng"}
          </Button>
        </>
      }
    >
      <form id="client-form" onSubmit={submit} className="space-y-4">
        <Field label="Tên khách hàng">
          <input autoFocus className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tình trạng">
            <select className={inputCls} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as ClientStatus })}>
              {Object.entries(CLIENT_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Mã số thuế">
            <input className={inputCls} value={f.taxCode} onChange={(e) => setF({ ...f, taxCode: e.target.value })} />
          </Field>
        </div>
        <Field label="Ngành sản xuất, kinh doanh">
          <input className={inputCls} value={f.industry} onChange={(e) => setF({ ...f, industry: e.target.value })} />
        </Field>
        <Field label="Địa chỉ">
          <input className={inputCls} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-[15px] font-semibold">Người liên hệ</legend>
          <div className="space-y-3">
            {contacts.map((c, i) => (
              <div key={c.id ?? i} className="grid grid-cols-2 gap-2 rounded-xl bg-water-2 p-3">
                {(
                  [
                    ["name", "Họ tên", "text"],
                    ["role", "Chức vụ", "text"],
                    ["phone", "Điện thoại", "tel"],
                    ["email", "Email", "email"],
                  ] as const
                ).map(([k, label, type]) => (
                  <input
                    key={k}
                    type={type}
                    aria-label={`${label} người liên hệ ${i + 1}`}
                    placeholder={label}
                    className={inputCls}
                    value={c[k] ?? ""}
                    onChange={(e) => setContact(i, { [k]: e.target.value })}
                  />
                ))}
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setContacts([...contacts, { name: "" }])} className="mt-2 text-sm text-deep hover:underline">
            Thêm người liên hệ
          </button>
        </fieldset>
        <Field label="Ghi chú">
          <textarea rows={3} className={inputCls} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
      </form>
    </Modal>
  );
}

function DealForm({ clients, clientId, deal, onClose }: { clients: Client[]; clientId: string; deal?: Deal; onClose: () => void }) {
  const update = useUrlUpdate();
  const [f, setF] = useState({
    clientId: clientId || clients[0]?.id || "",
    title: deal?.title ?? "",
    quoteDate: deal?.quoteDate ?? todayISO(),
    endDate: deal?.endDate ?? "",
    link: deal?.link ?? "",
    note: deal?.note ?? "",
  });
  // Hợp đồng đã ký thì giữ nguyên hạng mục đã chốt với khách
  const locked = deal?.stage === "signed";
  const [items, setItems] = useState<ItemDraft[]>(() => itemDrafts(deal));
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = locked ? f : { ...f, items };
      const saved = deal
        ? await api<Deal>(`${DEALS}/${deal.id}`, { method: "PATCH", body })
        : await api<Deal>(DEALS, { method: "POST", body });
      toast(deal ? "Đã lưu" : `Đã lập ${saved.code}`);
      refresh(DEALS);
      onClose();
      if (!deal) update({ xem: "hop-dong", mo: null, hd: saved.id });
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={deal ? "Sửa báo giá, hợp đồng" : "Lập báo giá"}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" type="submit" form="deal-form" busy={busy} disabled={!f.title.trim() || !f.clientId}>
            {deal ? "Lưu" : "Lập báo giá"}
          </Button>
        </>
      }
    >
      <form id="deal-form" onSubmit={submit} className="space-y-4">
        <Field label="Khách hàng">
          <select className={inputCls} value={f.clientId} onChange={(e) => setF({ ...f, clientId: e.target.value })}>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tên báo giá">
          <input
            autoFocus
            className={inputCls}
            value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })}
            placeholder="Ví dụ: Gói hồ sơ môi trường nhà máy A"
          />
        </Field>
        {!locked && <ItemEditor items={items} onChange={setItems} />}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Ngày báo giá">
            <input type="date" className={inputCls} value={f.quoteDate} onChange={(e) => setF({ ...f, quoteDate: e.target.value })} />
          </Field>
          <Field label="Hợp đồng hết hiệu lực">
            <input type="date" className={inputCls} value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} />
          </Field>
        </div>
        <Field label="Đường dẫn file báo giá, hợp đồng">
          <input type="url" className={inputCls} value={f.link} placeholder="https://" onChange={(e) => setF({ ...f, link: e.target.value })} />
        </Field>
        <Field label="Ghi chú">
          <textarea rows={3} className={inputCls} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
      </form>
    </Modal>
  );
}
