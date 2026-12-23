"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { useMe } from "../AppShell";
import { api, fetcher, refresh, toast, toastError } from "../client";
import { useUrlState } from "../hooks";
import { IconLink, IconPlus, IconTrash } from "../icons";
import { Button, Chip, Drawer, Empty, Field, Loading, Modal, cx, inputBase, inputCls, type Tone } from "../ui";
import { DOC_REMIND_DAYS, DOC_TYPES, type Client, type DocType, type OfficeDoc, type Project } from "@/lib/types";
import { diffDays, fmtDate, todayISO } from "@/lib/time";

const KEY = "/api/documents";

function expiry(d: OfficeDoc, today: string): { text: string; tone: Tone; soon: boolean } | null {
  if (!d.expiresAt) return null;
  const n = diffDays(today, d.expiresAt);
  if (n < 0) return { text: `Hết hạn ${-n} ngày`, tone: "rust", soon: true };
  if (n === 0) return { text: "Hết hạn hôm nay", tone: "rust", soon: true };
  if (n <= DOC_REMIND_DAYS) return { text: `Còn ${n} ngày`, tone: "amber", soon: true };
  return { text: `Hạn ${fmtDate(d.expiresAt)}`, tone: "neutral", soon: false };
}

export default function DocumentsView() {
  const { data: docs } = useSWR<OfficeDoc[]>(KEY, fetcher, { refreshInterval: 30000 });
  const { data: clients } = useSWR<Client[]>("/api/clients", fetcher);
  const { data: projects } = useSWR<Project[]>("/api/projects", fetcher);
  const [type, setType] = useState<DocType | "all">("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useUrlState("mo");
  const [creating, setCreating] = useUrlState("tao");
  const today = todayISO();

  if (!docs || !clients || !projects) return <Loading rows={6} />;
  const open = docs.find((d) => d.id === openId);
  const nameOf = (d: OfficeDoc) => clients.find((c) => c.id === d.clientId)?.name;
  const expiring = docs
    .filter((d) => expiry(d, today)?.soon)
    .sort((a, b) => a.expiresAt!.localeCompare(b.expiresAt!));
  const term = q.trim().toLowerCase();
  const shown = docs
    .filter((d) => type === "all" || d.type === type)
    .filter((d) => !term || `${d.number ?? ""} ${d.title} ${d.party ?? ""} ${nameOf(d) ?? ""}`.toLowerCase().includes(term));

  const add = (
    <Button variant="primary" icon={<IconPlus size={17} />} onClick={() => setCreating("1")}>
      Lưu tài liệu
    </Button>
  );

  return (
    <div className="space-y-5">
      {expiring.length > 0 && (
        <section className="rounded-2xl border border-amber/25 bg-amber-bg p-4 sm:p-5">
          <h2 className="text-[17px] font-bold text-ink">Giấy tờ đã hoặc sắp hết hạn</h2>
          <ul className="mt-2 divide-y divide-amber/15">
            {expiring.map((d) => {
              const e = expiry(d, today)!;
              return (
                <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
                  <span className="min-w-0 flex-[1_1_220px]">
                    <span className="block text-[15px] font-medium">{d.title}</span>
                    <span className="text-[13px] text-ink-2">{[d.number, nameOf(d) ?? "Giấy tờ của Egreen"].filter(Boolean).join(", ")}</span>
                  </span>
                  <Chip tone={e.tone} className={e.tone === "amber" ? "bg-white" : undefined}>
                    {e.text}
                  </Chip>
                  <Button onClick={() => setOpenId(d.id)}>Xem</Button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm số văn bản, trích yếu, cơ quan…"
          aria-label="Tìm tài liệu"
          className={cx(inputBase, "h-11 w-full py-0 text-sm md:max-w-sm")}
        />
        <span className="hidden flex-1 md:block" />
        {add}
      </div>

      <div className="scroll-thin -mx-4 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-5" role="group" aria-label="Lọc tài liệu">
          {(["all", ...(Object.keys(DOC_TYPES) as DocType[])] as const).map((t) => (
            <button
              key={t}
              onClick={() => setType(t)}
              aria-pressed={type === t}
              className={cx(
                "-mb-px shrink-0 border-b-2 pt-1 pb-2.5 text-sm whitespace-nowrap",
                type === t ? "border-deep font-semibold text-deep" : "border-transparent text-ink-2 hover:text-ink",
              )}
            >
              {t === "all" ? "Tất cả" : DOC_TYPES[t]}{" "}
              <span className="text-xs text-muted">{t === "all" ? docs.length : docs.filter((d) => d.type === t).length}</span>
            </button>
          ))}
        </div>
      </div>

      {!docs.length ? (
        <Empty
          title="Chưa có tài liệu nào."
          text="Lưu công văn, giấy phép, hồ sơ bàn giao kèm đường dẫn tới file. Giấy tờ có ngày hết hạn sẽ được nhắc trước."
          action={add}
        />
      ) : !shown.length ? (
        <Empty title="Không có tài liệu nào khớp." />
      ) : (
        <ul className="divide-y divide-line-2 overflow-hidden rounded-xl border border-line bg-white">
          {shown.map((d) => {
            const e = expiry(d, today);
            return (
              <li key={d.id}>
                <button
                  onClick={() => setOpenId(d.id)}
                  className="grid w-full grid-cols-1 gap-x-6 gap-y-1.5 px-4 py-3.5 text-left hover:bg-water-2 md:grid-cols-[minmax(0,1fr)_130px_96px_140px] md:items-center"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{d.title}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {[d.number, d.party, nameOf(d) !== d.party && nameOf(d)].filter(Boolean).join(", ")}
                    </span>
                  </span>
                  <span className="text-[13px] text-ink-2">{DOC_TYPES[d.type]}</span>
                  <span className="text-[13px] text-ink-2">{fmtDate(d.date)}</span>
                  <span className="md:text-right">{e && <Chip tone={e.tone}>{e.text}</Chip>}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {creating !== null && <DocForm clients={clients} projects={projects} onClose={() => setCreating(null)} />}
      {open && <DocDetail key={open.id} doc={open} clients={clients} projects={projects} onClose={() => setOpenId(null)} />}
    </div>
  );
}

type Refs = { clients: Client[]; projects: Project[]; onClose: () => void };

function DocDetail({ doc, clients, projects, onClose }: Refs & { doc: OfficeDoc }) {
  const me = useMe();
  const [editing, setEditing] = useState(false);
  const client = clients.find((c) => c.id === doc.clientId);
  const project = projects.find((p) => p.id === doc.projectId);
  const e = expiry(doc, todayISO());

  async function remove() {
    if (!confirm(`Xoá "${doc.title}"? File gốc trên Google Drive hoặc OneDrive vẫn còn.`)) return;
    try {
      await api(`${KEY}/${doc.id}`, { method: "DELETE" });
      toast("Đã xoá tài liệu");
      refresh(KEY);
      onClose();
    } catch (err) {
      toastError(err);
    }
  }

  if (editing) return <DocForm doc={doc} clients={clients} projects={projects} onClose={() => setEditing(false)} />;

  const rows: [string, React.ReactNode][] = [
    ["Số, ký hiệu", doc.number],
    [doc.type === "di" ? "Nơi nhận" : doc.type === "den" ? "Nơi gửi" : "Nơi cấp, bên nhận", doc.party],
    ["Ngày văn bản", fmtDate(doc.date)],
    ["Ngày hết hạn", fmtDate(doc.expiresAt)],
    ["Khách hàng", client && <Link href={`/khach-hang?mo=${client.id}`} className="text-deep underline">{client.name}</Link>],
    ["Dự án", project && <Link href={`/du-an?mo=${project.id}`} className="text-deep underline">{project.name}</Link>],
  ];

  return (
    <Drawer
      open
      onClose={onClose}
      title={
        <>
          <p className="text-[13px] text-muted">{DOC_TYPES[doc.type]}</p>
          <h2 className="text-lg leading-snug font-bold text-deep-2">{doc.title}</h2>
          {e && (
            <div className="mt-1.5">
              <Chip tone={e.tone}>{e.text}</Chip>
            </div>
          )}
        </>
      }
      footer={
        <>
          {doc.creatorId === me.user.id && (
            <Button variant="danger" icon={<IconTrash size={16} />} onClick={remove}>
              Xoá
            </Button>
          )}
          <Button onClick={() => setEditing(true)}>Sửa</Button>
          {doc.link && (
            <a href={doc.link} target="_blank" rel="noreferrer" className="btn btn-primary h-11 px-4 text-sm">
              <IconLink size={16} /> Mở file
            </a>
          )}
        </>
      }
    >
      <dl className="grid grid-cols-[130px_1fr] gap-y-3 text-sm">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="min-w-0 break-words">{v}</dd>
            </div>
          ))}
      </dl>
      {doc.note && <p className="mt-5 text-sm whitespace-pre-wrap text-ink-2">{doc.note}</p>}
      {!doc.link && <p className="mt-5 rounded-xl bg-water-2 px-4 py-3 text-sm text-ink-2">Chưa gắn đường dẫn tới file. Bấm Sửa để thêm link Google Drive hoặc OneDrive.</p>}
    </Drawer>
  );
}

function DocForm({ doc, clients, projects, onClose }: Refs & { doc?: OfficeDoc }) {
  const [f, setF] = useState({
    type: doc?.type ?? ("den" as DocType),
    title: doc?.title ?? "",
    number: doc?.number ?? "",
    party: doc?.party ?? "",
    date: doc?.date ?? todayISO(),
    expiresAt: doc?.expiresAt ?? "",
    clientId: doc?.clientId ?? "",
    projectId: doc?.projectId ?? "",
    link: doc?.link ?? "",
    note: doc?.note ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(doc ? `${KEY}/${doc.id}` : KEY, { method: doc ? "PATCH" : "POST", body: f });
      toast("Đã lưu tài liệu");
      refresh(KEY);
      onClose();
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
      title={doc ? "Sửa tài liệu" : "Lưu tài liệu"}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button variant="primary" type="submit" form="doc-form" busy={busy} disabled={!f.title.trim()}>
            Lưu
          </Button>
        </>
      }
    >
      <form id="doc-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Loại">
            <select className={inputCls} value={f.type} onChange={set("type")}>
              {Object.entries(DOC_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Số, ký hiệu">
            <input className={inputCls} value={f.number} onChange={set("number")} />
          </Field>
        </div>
        <Field label="Tên hoặc trích yếu">
          <input autoFocus className={inputCls} value={f.title} onChange={set("title")} />
        </Field>
        <Field label="Cơ quan gửi, nơi nhận hoặc nơi cấp">
          <input className={inputCls} value={f.party} onChange={set("party")} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày văn bản">
            <input type="date" className={inputCls} value={f.date} onChange={set("date")} />
          </Field>
          <Field label="Ngày hết hạn" hint={`Nhắc trước ${DOC_REMIND_DAYS} ngày`}>
            <input type="date" className={inputCls} value={f.expiresAt} onChange={set("expiresAt")} />
          </Field>
        </div>
        <Field label="Khách hàng">
          <select className={inputCls} value={f.clientId} onChange={set("clientId")}>
            <option value="">Không gắn, giấy tờ của Egreen</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Dự án">
          <select className={inputCls} value={f.projectId} onChange={set("projectId")}>
            <option value="">Không gắn dự án</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Đường dẫn file" hint="Dán link Google Drive, OneDrive hoặc SharePoint.">
          <input type="url" className={inputCls} value={f.link} placeholder="https://" onChange={set("link")} />
        </Field>
        <Field label="Ghi chú">
          <textarea rows={3} className={inputCls} value={f.note} onChange={set("note")} />
        </Field>
      </form>
    </Modal>
  );
}
