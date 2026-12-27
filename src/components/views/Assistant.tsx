"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import useSWR, { mutate as mutateKey } from "swr";
import { useBannerOffset, useMe } from "../AppShell";
import { api, fetcher, toastError } from "../client";
import { useUrlState, useUrlUpdate } from "../hooks";
import { IconArrowUp, IconMenu, IconPlus, IconSpark, IconStop } from "../icons";
import { Loading, cx } from "../ui";
import { greeting, nowHM } from "@/lib/time";
import type { AiChat, AiMessage } from "@/lib/types";
import ChatList from "./assistant/ChatList";
import { EGREEN_PAGE, openBeside } from "./assistant/claudeWindow";
import HandoffDialog from "./assistant/HandoffDialog";
import Message, { PasteAnswer } from "./assistant/Message";

const SUGGESTIONS: Record<string, { label: string; prompt: string }[]> = {
  giamdoc: [
    { label: "Tóm tắt ngày làm việc", prompt: "Tóm tắt tình hình công việc hôm nay của chị: việc quá hạn, sắp đến hạn, hồ sơ chờ chị duyệt và lịch trong ngày. Gợi ý thứ tự ưu tiên." },
    { label: "Đánh giá tiến độ của PGĐ", prompt: "Tổng hợp các việc chị đã giao cho Phó Giám đốc: việc nào đúng tiến độ, việc nào chậm, cần nhắc gì." },
    { label: "Soạn quyết định giao nhiệm vụ", prompt: "Soạn mẫu quyết định giao nhiệm vụ cho cán bộ phụ trách hồ sơ giấy phép môi trường, theo thể thức Nghị định 30/2020/NĐ-CP. Để trống các chỗ cần điền." },
    { label: "Nội dung họp giao ban tuần", prompt: "Lập chương trình họp giao ban tuần cho Ban giám đốc dựa trên công việc và lịch hiện có." },
  ],
  phogiamdoc: [
    { label: "Tóm tắt ngày làm việc", prompt: "Tóm tắt tình hình công việc hôm nay của anh: việc quá hạn, sắp đến hạn, hồ sơ đang trình và lịch trong ngày. Gợi ý thứ tự ưu tiên." },
    { label: "Báo cáo tuần gửi Giám đốc", prompt: "Soạn báo cáo công việc tuần này gửi Giám đốc: việc đã xong, đang làm, vướng mắc và kế hoạch tuần tới, dựa trên dữ liệu văn phòng." },
    { label: "Email nhắc khách thanh toán", prompt: "Soạn email lịch sự nhắc khách hàng thanh toán đợt 2 hợp đồng thi công hệ thống xử lý nước thải. Để trống tên khách, số hợp đồng, số tiền." },
    { label: "Công văn gửi Sở NN&MT", prompt: "Soạn công văn gửi Sở Nông nghiệp và Môi trường xin gia hạn thời gian nộp báo cáo công tác bảo vệ môi trường cho khách hàng, theo thể thức Nghị định 30/2020/NĐ-CP." },
  ],
};

const LIST = "/api/ai/chats";
const chatUrl = (id: string) => `${LIST}/${id}`;
const NONE: AiMessage[] = [];

/** Câu hỏi đang chờ trả lời; before là các tin nhắn đứng trước nó */
type Pending = { chatId: string; before: AiMessage[]; q: string; a: string };

export default function AssistantView() {
  const me = useMe();
  const ready = Boolean(me.flags.ai);
  const offset = useBannerOffset();
  const updateUrl = useUrlUpdate();
  const [chatId, setChatId] = useUrlState("c");
  const [handoff] = useUrlState("hoi");

  const { data: chats } = useSWR<AiChat[]>(LIST, fetcher, { revalidateOnFocus: false });
  const [pending, setPending] = useState<Pending | null>(null);
  const live = pending && pending.chatId === chatId ? pending : null;
  const { data: saved, error } = useSWR<AiMessage[]>(chatId && !live ? chatUrl(chatId) : null, fetcher, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });

  const [input, setInput] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const [outside, setOutside] = useState<string | null>(null); // câu hỏi sắp mang sang claude.ai
  const stopper = useRef<AbortController | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  // Câu hỏi chuyển từ trang khác được đặt sẵn vào ô nhập của một cuộc mới, người dùng tự bấm gửi
  const [taken, setTaken] = useState<string | null>(null);
  if (handoff !== taken) {
    setTaken(handoff);
    if (handoff) setInput(handoff);
  }
  useEffect(() => {
    if (handoff) updateUrl({ hoi: null, c: null });
  }, [handoff, updateUrl]);

  const list = live ? live.before : (saved ?? NONE);
  const last = list[list.length - 1];
  const waiting = !live && last?.role === "user"; // câu hỏi cuối chưa có câu trả lời
  const empty = !chatId && !live;

  /* ---------------- Bám theo câu trả lời đang hiện dần ---------------- */

  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    follow.current = true;
  }, [chatId, live?.q]);
  useEffect(() => {
    const el = scroller.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [chatId, list.length, live?.q, live?.a]);

  // Ô nhập tự cao theo nội dung
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [input, empty]);

  // Cuộc mới thì gõ được ngay; trên điện thoại không tự bật bàn phím
  useEffect(() => {
    if (empty && window.matchMedia("(hover: hover)").matches) box.current?.focus();
  }, [empty]);

  function open(id: string | null) {
    setChatId(id);
    setListOpen(false);
  }

  /** from: vị trí câu hỏi được sửa hoặc hỏi lại */
  async function ask(text: string, from?: number) {
    const q = text.trim();
    if (!q || pending) return;
    if (!ready) {
      setOutside(q);
      return;
    }
    const id = chatId ?? crypto.randomUUID();
    const before = from === undefined ? list : list.slice(0, from);
    const stop = new AbortController();
    stopper.current = stop;
    if (from === undefined) setInput("");
    setPending({ chatId: id, before, q, a: "" });
    if (!chatId) setChatId(id);

    const askedAt = new Date().toISOString();
    let a = "";
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: id, message: q, from }),
        signal: stop.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Trợ lý chưa trả lời được, thử lại sau.");
      }
      void mutateKey(LIST);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        a += decoder.decode(value, { stream: true });
        setPending({ chatId: id, before, q, a });
      }
      await mutateKey(chatUrl(id), api<AiMessage[]>(chatUrl(id)), { revalidate: false });
    } catch (e) {
      // Bấm dừng hoặc mất mạng: giữ lại phần đã hiện
      const at = new Date().toISOString();
      const kept: AiMessage[] = [...before, { role: "user", content: q, at: askedAt }];
      if (a.trim()) kept.push({ role: "assistant", content: a, at, stopped: true });
      await mutateKey(chatUrl(id), kept, { revalidate: false });
      if (!stop.signal.aborted) toastError(e);
    } finally {
      stopper.current = null;
      setPending(null);
      void mutateKey(LIST);
    }
  }

  /** Ghi lại câu hỏi vừa mang sang claude.ai để dán câu trả lời về sau */
  async function keepQuestion(q: string) {
    const id = chatId ?? crypto.randomUUID();
    try {
      const next = await api<AiMessage[]>(chatUrl(id), { method: "POST", body: { question: q } });
      await mutateKey(chatUrl(id), next, { revalidate: false });
      void mutateKey(LIST);
      setInput("");
      if (!chatId) setChatId(id);
    } catch (e) {
      toastError(e);
    }
  }

  async function paste(answer: string) {
    if (!chatId) return;
    try {
      const next = await api<AiMessage[]>(chatUrl(chatId), { method: "POST", body: { answer } });
      await mutateKey(chatUrl(chatId), next, { revalidate: false });
      void mutateKey(LIST);
    } catch (e) {
      toastError(e);
    }
  }

  async function rename(id: string, title: string) {
    try {
      await api(chatUrl(id), { method: "PATCH", body: { title } });
      await mutateKey(LIST);
    } catch (e) {
      toastError(e);
    }
  }

  async function remove(c: AiChat) {
    if (!confirm(`Xoá cuộc trò chuyện “${c.title}”? Không khôi phục lại được.`)) return;
    if (pending?.chatId === c.id) stopper.current?.abort();
    try {
      await api(chatUrl(c.id), { method: "DELETE" });
      if (c.id === chatId) setChatId(null);
      await mutateKey(LIST);
    } catch (e) {
      toastError(e);
    }
  }

  const title = chats?.find((c) => c.id === chatId)?.title ?? (chatId ? "Trò chuyện" : "Cuộc trò chuyện mới");

  const composer = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void ask(input);
      }}
      className="rounded-3xl border-[1.5px] border-edge bg-white p-2 shadow-[0_10px_30px_-18px_rgba(31,58,27,.45)] transition-[border-color,box-shadow] focus-within:border-deep focus-within:ring-3 focus-within:ring-[#d3ebbe]"
    >
      <textarea
        ref={box}
        rows={1}
        value={input}
        maxLength={8000}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void ask(input);
          }
        }}
        placeholder={empty ? "Hôm nay em giúp gì được?" : "Nhắn tiếp cho trợ lý"}
        aria-label="Tin nhắn cho trợ lý"
        className="scroll-thin block max-h-[220px] min-h-12 w-full resize-none bg-transparent px-3 py-2.5 text-base leading-relaxed outline-none placeholder:text-muted"
      />
      <div className="flex items-center gap-3 pl-3">
        <p className="min-w-0 flex-1 truncate text-[13px] text-muted">
          {ready ? me.flags.ai : "Trả lời bằng tài khoản Claude của bạn"}
        </p>
        {live ? (
          <button type="button" onClick={() => stopper.current?.abort()} className={cx(sendCls, "bg-ink")} aria-label="Dừng trả lời">
            <IconStop size={20} />
          </button>
        ) : (
          <button type="submit" disabled={!input.trim() || !!pending} className={cx(sendCls, "bg-deep hover:bg-deep-3")} aria-label="Gửi">
            <IconArrowUp size={20} />
          </button>
        )}
      </div>
    </form>
  );

  return (
    <section
      style={offset}
      className="relative flex h-[calc(100dvh-14.5rem-var(--banner))] min-h-[480px] overflow-hidden rounded-2xl border border-line bg-white lg:h-[calc(100dvh-12rem-var(--banner))]"
    >
      <ChatList
        chats={chats}
        activeId={chatId}
        open={listOpen}
        onClose={() => setListOpen(false)}
        onOpen={open}
        onRename={rename}
        onDelete={remove}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 shrink-0 items-center gap-1 px-2 sm:px-4">
          <button onClick={() => setListOpen(true)} className={cx(headCls, "lg:hidden")} aria-label="Mở danh sách trò chuyện">
            <IconMenu size={20} />
          </button>
          <h2 className="min-w-0 flex-1 truncate px-1 text-[15px] font-semibold">{title}</h2>
          {!ready && (
            <a
              href={EGREEN_PAGE}
              target="_blank"
              rel="noopener noreferrer"
              onClick={openBeside}
              className="btn btn-secondary min-h-11 shrink-0 px-4 text-[15px]"
            >
              <IconSpark size={18} />
              <span>
                Mở Claude<span className="hidden lg:inline"> cạnh app</span>
              </span>
            </a>
          )}
          {chatId && (
            <button onClick={() => open(null)} className={cx(headCls, "lg:hidden")} aria-label="Cuộc trò chuyện mới">
              <IconPlus size={20} />
            </button>
          )}
        </div>

        {empty ? (
          <div className="scroll-thin flex flex-1 overflow-y-auto px-4 pb-6 sm:px-8">
            <div className="m-auto w-full max-w-[720px]">
              <p className="mb-6 text-center text-[26px] leading-tight font-bold tracking-tight text-balance text-deep-2 sm:text-[34px]">
                {greeting(nowHM())}, {me.user.salutation}
              </p>
              {composer}
              {!ready && (
                <p className="mx-auto mt-3 max-w-[60ch] text-center text-sm text-pretty text-muted">
                  Bấm gửi để xem trước câu hỏi kèm dữ liệu văn phòng, rồi mở Claude cạnh app để trả lời. Không cần dữ liệu thì bấm Mở Claude và hỏi thẳng.
                </p>
              )}
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {(SUGGESTIONS[me.user.id] ?? []).map((s) => (
                  <button
                    key={s.label}
                    onClick={() => {
                      setInput(s.prompt);
                      box.current?.focus();
                    }}
                    className="min-h-11 rounded-full border border-line px-4 text-sm font-medium text-ink-2 transition-colors hover:border-edge hover:bg-water-2"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div
              ref={scroller}
              onScroll={(e) => {
                const el = e.currentTarget;
                follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
              }}
              className="scroll-thin flex-1 overflow-y-auto px-4 pt-2 pb-6 sm:px-8"
            >
              <div className="mx-auto max-w-[720px] space-y-7">
                {!live && !saved && !error && <Loading rows={3} />}
                {error && !live && <Note>Không mở được cuộc trò chuyện này. Có thể nó đã bị xoá.</Note>}
                {list.map((m, i) => (
                  <Message
                    key={`${chatId}-${i}-${m.at}`}
                    m={m}
                    onEdit={ready && !pending && m.role === "user" ? (text) => void ask(text, i) : undefined}
                    onRetry={
                      ready && !pending && m.role === "assistant" && i === list.length - 1 && list[i - 1]?.role === "user"
                        ? () => void ask(list[i - 1].content, i - 1)
                        : undefined
                    }
                  />
                ))}
                {live && (
                  <>
                    <Message m={{ role: "user", content: live.q, at: "" }} />
                    <Message m={{ role: "assistant", content: live.a, at: "" }} streaming />
                  </>
                )}
                {waiting &&
                  (ready ? (
                    <Note>
                      Câu này chưa có câu trả lời.{" "}
                      <button onClick={() => void ask(last.content, list.length - 1)} className="font-semibold text-deep underline">
                        Hỏi lại
                      </button>
                    </Note>
                  ) : (
                    <PasteAnswer onSave={paste} onAgain={() => setOutside(last.content)} />
                  ))}
              </div>
            </div>
            <div className="px-3 pb-3 sm:px-8">
              <div className="mx-auto max-w-[720px]">
                {composer}
                <p className="mt-2 text-center text-xs text-muted">Trợ lý có thể nhầm. Kiểm tra lại số liệu và quy định trước khi dùng.</p>
              </div>
            </div>
          </>
        )}
      </div>

      {outside && (
        <HandoffDialog
          question={outside}
          onClose={() => setOutside(null)}
          onSent={() => {
            // Mở lại câu đang chờ thì không ghi thêm lần nữa
            if (!(waiting && last.content === outside)) void keepQuestion(outside);
          }}
        />
      )}
    </section>
  );
}

const sendCls =
  "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-white transition-colors disabled:cursor-default disabled:bg-line disabled:text-muted";
const headCls = "grid size-11 shrink-0 place-items-center rounded-[10px] text-ink-2 hover:bg-water-2";

function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-water-2 px-4 py-3 text-sm text-ink-2">{children}</p>;
}
