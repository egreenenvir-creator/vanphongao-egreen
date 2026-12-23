"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useBannerOffset, useMe, useSummary } from "../AppShell";
import { api, fetcher, refresh, toast, toastError } from "../client";
import { useUrlState } from "../hooks";
import { IconPin, IconPlus, IconSend, IconTrash } from "../icons";
import { Avatar, Button, Empty, Field, Loading, cx, inputCls } from "../ui";
import { PEOPLE, type Message, type Post } from "@/lib/types";
import { dayOf, longDate, relativeTime, timeOf, todayISO } from "@/lib/time";

export default function MessagesView() {
  const [view, setView] = useUrlState("xem");
  const tab: "chat" | "board" = view === "bang-tin" ? "board" : "chat";
  const setTab = (t: "chat" | "board") => setView(t === "board" ? "bang-tin" : null);

  return (
    <div>
      <div className="mb-4 flex gap-1 border-b border-line lg:hidden" role="tablist">
        {(
          [
            ["chat", "Tin nhắn"],
            ["board", "Bảng tin"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cx(
              "-mb-px border-b-2 px-3 py-2 text-sm",
              tab === id ? "border-deep font-semibold text-deep" : "border-transparent text-ink-2",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className={cx(tab !== "chat" && "hidden lg:block")}>
          <Chat />
        </div>
        <div className={cx(tab !== "board" && "hidden lg:block")}>
          <Board />
        </div>
      </div>
    </div>
  );
}

/* ---------------- Tin nhắn giữa hai lãnh đạo ---------------- */

function Chat() {
  const me = useMe();
  const { data: msgs, mutate } = useSWR<Message[]>("/api/messages", fetcher, { refreshInterval: 4000 });
  const { data: summary } = useSummary();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const lastId = msgs?.[msgs.length - 1]?.id;

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [lastId]);

  // Đánh dấu đã đọc khi đang mở cuộc trò chuyện
  useEffect(() => {
    if (summary && summary.unreadMessages > 0 && document.visibilityState === "visible") {
      void api("/api/messages/seen", { method: "POST" }).then(() => refresh());
    }
  }, [summary, lastId]);

  const groups = useMemo(() => {
    const g: { day: string; items: Message[] }[] = [];
    for (const m of msgs ?? []) {
      const d = dayOf(m.createdAt);
      if (!g.length || g[g.length - 1].day !== d) g.push({ day: d, items: [] });
      g[g.length - 1].items.push(m);
    }
    return g;
  }, [msgs]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      const msg = await api<Message>("/api/messages", { method: "POST", body: { text: body } });
      setText("");
      await mutate([...(msgs ?? []), msg], { revalidate: false });
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  const today = todayISO();
  const offset = useBannerOffset();

  return (
    <section
      style={offset}
      className="flex h-[calc(100dvh-20rem-var(--banner))] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-line bg-white lg:h-[calc(100dvh-13.5rem-var(--banner))]"
    >
      <div className="flex items-center gap-3 border-b border-line-2 px-4 py-3">
        <Avatar person={me.other} size={34} />
        <div className="leading-tight">
          <p className="text-sm font-semibold">{me.other.name}</p>
          <p className="text-xs text-muted">{me.other.title}</p>
        </div>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto px-4 py-4">
        {!msgs ? (
          <Loading rows={3} />
        ) : msgs.length === 0 ? (
          <p className="mt-10 text-center text-sm text-muted">
            Chưa có tin nhắn. Gửi lời nhắn đầu tiên cho {me.other.salutation}.
          </p>
        ) : (
          groups.map((g) => (
            <div key={g.day} className="mb-4">
              <p className="mb-3 text-center text-xs text-muted">{g.day === today ? "Hôm nay" : longDate(g.day)}</p>
              <div className="space-y-1.5">
                {g.items.map((m) => {
                  const mine = m.fromId === me.user.id;
                  return (
                    <div key={m.id} className={cx("flex", mine ? "justify-end" : "justify-start")}>
                      <div
                        className={cx(
                          "max-w-[80%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug",
                          mine ? "rounded-br-md bg-deep text-white" : "rounded-bl-md bg-line-2 text-ink",
                        )}
                      >
                        <p className="whitespace-pre-wrap">{m.text}</p>
                        <p className={cx("mt-0.5 text-right text-[11px]", mine ? "text-water/70" : "text-muted")}>
                          {timeOf(m.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
        <div ref={bottom} />
      </div>
      <form onSubmit={send} className="flex items-end gap-2 border-t border-line-2 p-3">
        <textarea
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
          placeholder={`Nhắn cho ${me.other.salutation}…`}
          className={cx(inputCls, "max-h-32 min-h-10 resize-none")}
          aria-label="Nội dung tin nhắn"
        />
        <Button type="submit" variant="primary" disabled={busy || !text.trim()} aria-label="Gửi">
          <IconSend size={17} />
        </Button>
      </form>
    </section>
  );
}

/* ---------------- Bảng tin ---------------- */

function Board() {
  const me = useMe();
  const { data: posts, mutate } = useSWR<Post[]>("/api/posts", fetcher, { refreshInterval: 30000 });
  const [writing, setWriting] = useState(false);
  const [f, setF] = useState({ title: "", content: "", pinned: false });
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/posts", { method: "POST", body: f });
      toast("Đã đăng thông báo");
      setF({ title: "", content: "", pinned: false });
      setWriting(false);
      void mutate();
      refresh();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function pin(p: Post) {
    try {
      await api(`/api/posts/${p.id}`, { method: "PATCH", body: { pinned: !p.pinned } });
      void mutate();
    } catch (err) {
      toastError(err);
    }
  }

  async function remove(p: Post) {
    if (!confirm(`Xoá thông báo "${p.title}"?`)) return;
    try {
      await api(`/api/posts/${p.id}`, { method: "DELETE" });
      toast("Đã xoá thông báo");
      void mutate();
    } catch (err) {
      toastError(err);
    }
  }

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Bảng tin</h2>
        {!writing && (
          <Button size="sm" icon={<IconPlus size={15} />} onClick={() => setWriting(true)}>
            Đăng thông báo
          </Button>
        )}
      </div>

      {writing && (
        <form onSubmit={submit} className="anim-rise mb-4 space-y-3 rounded-xl border border-line bg-white p-4">
          <Field label="Tiêu đề">
            <input autoFocus className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </Field>
          <Field label="Nội dung" hint="Có thể dùng gạch đầu dòng bằng dấu - ở đầu dòng.">
            <textarea rows={5} className={inputCls} value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.pinned}
              onChange={(e) => setF({ ...f, pinned: e.target.checked })}
              className="accent-deep"
            />
            Ghim lên đầu
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" onClick={() => setWriting(false)}>
              Huỷ
            </Button>
            <Button type="submit" variant="primary" busy={busy} disabled={!f.title.trim()}>
              Đăng thông báo
            </Button>
          </div>
        </form>
      )}

      {!posts ? (
        <Loading rows={2} />
      ) : posts.length === 0 ? (
        <Empty title="Chưa có thông báo." text="Đăng quy định, kế hoạch tuần hay thông tin chung cho cả hai cùng xem." />
      ) : (
        <ul className="space-y-3">
          {posts.map((p) => (
            <li key={p.id} className={cx("rounded-xl border bg-white p-4", p.pinned ? "border-deep-3/40" : "border-line")}>
              <div className="flex items-start gap-3">
                <Avatar person={PEOPLE[p.authorId]} size={28} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-semibold leading-snug">
                    {p.pinned && <IconPin size={14} className="shrink-0 text-deep-3" aria-label="Đã ghim" />}
                    {p.title}
                  </p>
                  <p className="text-xs text-muted">
                    {PEOPLE[p.authorId].title}, {relativeTime(p.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0">
                  <button
                    onClick={() => pin(p)}
                    className="rounded-md p-1.5 text-muted hover:bg-line-2 hover:text-ink"
                    title={p.pinned ? "Bỏ ghim" : "Ghim lên đầu"}
                  >
                    <IconPin size={15} />
                  </button>
                  {p.authorId === me.user.id && (
                    <button
                      onClick={() => remove(p)}
                      className="rounded-md p-1.5 text-muted hover:bg-rust-bg hover:text-rust"
                      title="Xoá thông báo"
                    >
                      <IconTrash size={15} />
                    </button>
                  )}
                </div>
              </div>
              {p.content && (
                <div className="prose-vpa mt-3 text-ink-2">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{p.content}</ReactMarkdown>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
