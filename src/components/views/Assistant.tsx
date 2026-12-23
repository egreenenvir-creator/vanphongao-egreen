"use client";

import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useBannerOffset, useMe } from "../AppShell";
import { api, fetcher, toast, toastError } from "../client";
import { useUrlState } from "../hooks";
import { IconCopy, IconSend, IconSpark, IconTrash } from "../icons";
import { Avatar, Button, cx, inputCls } from "../ui";
import type { AiMessage } from "@/lib/types";
import { relativeTime } from "@/lib/time";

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

export default function AssistantView() {
  const me = useMe();
  const { data: history, mutate } = useSWR<AiMessage[]>("/api/ai/history", fetcher, { revalidateOnFocus: false });
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<{ q: string; a: string } | null>(null);
  const [handoff, setHandoff] = useUrlState("hoi");
  const bottom = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  const ready = Boolean(me.flags.ai);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [history?.length, pending?.a]);

  async function ask(q: string) {
    const question = q.trim();
    if (!question || pending) return;
    setInput("");
    setPending({ q: question, a: "" });
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error ?? "Trợ lý chưa trả lời được, thử lại sau.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setPending({ q: question, a: acc });
      }
      await mutate();
    } catch (e) {
      toastError(e);
      setInput(question);
    } finally {
      setPending(null);
    }
  }

  async function clearAll() {
    if (!confirm("Xoá toàn bộ cuộc trò chuyện với trợ lý?")) return;
    try {
      await api("/api/ai/history", { method: "DELETE" });
      await mutate([], { revalidate: false });
    } catch (e) {
      toastError(e);
    }
  }

  const list = history ?? [];
  const empty = list.length === 0 && !pending;
  const offset = useBannerOffset();

  return (
    <section
      style={offset}
      className="flex h-[calc(100dvh-16.5rem-var(--banner))] min-h-[460px] flex-col overflow-hidden rounded-2xl border border-line bg-white lg:h-[calc(100dvh-13.5rem-var(--banner))]"
    >
      <div className="flex items-center gap-3 border-b border-line-2 px-4 py-3">
        <span className="grid size-9 place-items-center rounded-xl bg-water text-deep">
          <IconSpark size={19} />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-sm font-semibold">Trợ lý của {me.user.salutation}</p>
          <p className="truncate text-xs text-muted">
            {ready ? `Đọc được việc, trình ký, lịch của văn phòng. ${me.flags.ai}` : "Chưa kết nối mô hình AI"}
          </p>
        </div>
        {list.length > 0 && (
          <Button size="sm" variant="ghost" icon={<IconTrash size={15} />} onClick={clearAll}>
            <span className="hidden sm:inline">Xoá trò chuyện</span>
          </Button>
        )}
      </div>

      <div className="scroll-thin flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {!ready && <SetupNotice />}
        {ready && empty && !handoff && (
          <div className="mx-auto max-w-2xl">
            <p className="text-lg font-semibold">{me.user.salutation[0].toUpperCase() + me.user.salutation.slice(1)} cần em giúp gì?</p>
            <p className="mt-1 text-sm text-muted">
              Em xem được công việc, hồ sơ trình ký, lịch và bảng tin của văn phòng (không đọc tin nhắn riêng), nên có
              thể tóm tắt, nhắc hạn, soạn văn bản và góp ý hồ sơ.
            </p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {(SUGGESTIONS[me.user.id] ?? []).map((s) => (
                <button
                  key={s.label}
                  onClick={() => ask(s.prompt)}
                  className="rounded-xl border border-line px-4 py-3 text-left hover:border-deep-3/40 hover:bg-water-2"
                >
                  <span className="block text-sm font-medium">{s.label}</span>
                  <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{s.prompt}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="mx-auto max-w-3xl space-y-5">
          {list.map((m, i) => (
            <Bubble key={i} m={m} />
          ))}
          {pending && (
            <>
              <Bubble m={{ role: "user", content: pending.q, at: new Date().toISOString() }} />
              <Bubble m={{ role: "assistant", content: pending.a || "Đang soạn…", at: "" }} streaming />
            </>
          )}
        </div>
        {handoff && (
          <div className="mx-auto mt-5 max-w-3xl rounded-xl border border-deep-3/30 bg-water-2 p-4">
            <p className="text-sm font-semibold">Câu hỏi chuyển từ trang khác</p>
            <p className="mt-1 line-clamp-4 text-sm whitespace-pre-wrap text-ink-2">{handoff}</p>
            <div className="mt-3 flex gap-2">
              <Button
                size="sm"
                variant="primary"
                disabled={!ready || !!pending}
                onClick={() => {
                  const q = handoff;
                  setHandoff(null);
                  void ask(q);
                }}
              >
                Gửi cho trợ lý
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setInput(handoff);
                  setHandoff(null);
                }}
              >
                Sửa trước khi gửi
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setHandoff(null)}>
                Bỏ qua
              </Button>
            </div>
          </div>
        )}
        <div ref={bottom} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
        className="flex items-end gap-2 border-t border-line-2 p-3"
      >
        <textarea
          ref={box}
          rows={2}
          value={input}
          disabled={!ready}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void ask(input);
            }
          }}
          placeholder={ready ? "Hỏi trợ lý, ví dụ: soạn tờ trình mua hoá chất PAC tháng tới…" : "Kết nối AI để bắt đầu"}
          className={cx(inputCls, "max-h-40 min-h-12 resize-none")}
          aria-label="Câu hỏi cho trợ lý"
        />
        <Button type="submit" variant="primary" disabled={!ready || !!pending || !input.trim()} aria-label="Gửi câu hỏi">
          <IconSend size={17} />
        </Button>
      </form>
    </section>
  );
}

function Bubble({ m, streaming }: { m: AiMessage; streaming?: boolean }) {
  const me = useMe();
  if (m.role === "user") {
    return (
      <div className="flex justify-end gap-2.5">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-water-2 px-4 py-2.5 text-[15px] whitespace-pre-wrap">
          {m.content}
        </div>
        <Avatar person={me.user} size={28} />
      </div>
    );
  }
  return (
    <div className="flex gap-2.5">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-deep text-water">
        <IconSpark size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <div className={cx("prose-vpa", streaming && "opacity-90")}>
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
        </div>
        {!streaming && (
          <div className="mt-1.5 flex items-center gap-3 text-xs text-muted">
            {m.at && <span>{relativeTime(m.at)}</span>}
            <button
              onClick={() =>
                navigator.clipboard
                  .writeText(m.content)
                  .then(() => toast("Đã chép nội dung"))
                  .catch(() => toast("Trình duyệt không cho chép tự động", "error"))
              }
              className="inline-flex items-center gap-1 hover:text-ink"
            >
              <IconCopy size={13} /> Chép
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function SetupNotice() {
  return (
    <div className="mx-auto max-w-2xl rounded-xl border border-amber/30 bg-amber-bg/60 p-5 text-sm leading-relaxed">
      <p className="font-semibold">Trợ lý AI chưa được kết nối</p>
      <p className="mt-1 text-ink-2">Chọn một trong hai cách, rồi khởi động lại app (hoặc deploy lại trên Vercel):</p>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-ink-2">
        <li>
          Lấy khoá API tại console.anthropic.com, thêm biến môi trường <code className="rounded bg-white px-1">ANTHROPIC_API_KEY</code>.
        </li>
        <li>
          Nếu chạy trên Vercel: bật AI Gateway cho dự án (Vercel tự cấp quyền), hoặc thêm{" "}
          <code className="rounded bg-white px-1">AI_GATEWAY_API_KEY</code>.
        </li>
      </ol>
      <p className="mt-2 text-ink-2">Chi tiết từng bước có trong README của kho mã.</p>
    </div>
  );
}
