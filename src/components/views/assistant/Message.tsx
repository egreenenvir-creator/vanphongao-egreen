"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "../../client";
import { IconCopy, IconEdit, IconRefresh } from "../../icons";
import { Button, cx, inputCls } from "../../ui";
import type { AiMessage } from "@/lib/types";
import { relativeTime } from "@/lib/time";

function copy(text: string) {
  navigator.clipboard
    .writeText(text)
    .then(() => toast("Đã chép nội dung"))
    .catch(() => toast("Trình duyệt không cho chép tự động", "error"));
}

const act = "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] text-muted hover:bg-water-2 hover:text-ink";

export default function Message({
  m,
  streaming,
  onEdit,
  onRetry,
}: {
  m: AiMessage;
  streaming?: boolean;
  onEdit?: (text: string) => void;
  onRetry?: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  if (m.role === "user") {
    if (draft !== null) {
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setDraft(null);
            onEdit?.(draft);
          }}
          className="rounded-2xl bg-water-2 p-3"
        >
          <textarea
            autoFocus
            rows={4}
            maxLength={8000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Sửa câu hỏi"
            className={cx(inputCls, "resize-y")}
          />
          <p className="mt-2 text-[13px] text-muted">Các tin nhắn sau câu này sẽ được thay bằng câu trả lời mới.</p>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" size="sm" onClick={() => setDraft(null)}>
              Huỷ
            </Button>
            <Button type="submit" size="sm" variant="primary" disabled={!draft.trim()}>
              Gửi lại
            </Button>
          </div>
        </form>
      );
    }
    return (
      <div className="group flex flex-col items-end">
        <div className="max-w-[88%] rounded-2xl rounded-br-md bg-water px-4 py-2.5 text-base leading-relaxed wrap-anywhere whitespace-pre-wrap">
          {m.content}
        </div>
        {!streaming && m.at && (
          <div className="mt-1 flex items-center">
            <button onClick={() => copy(m.content)} className={act} aria-label="Chép câu hỏi">
              <IconCopy size={15} />
            </button>
            {onEdit && (
              <button onClick={() => setDraft(m.content)} className={act} aria-label="Sửa câu hỏi">
                <IconEdit size={15} />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {streaming && !m.content && (
        <p role="status" className="flex items-center gap-2.5 text-[15px] text-muted">
          <span className="size-2.5 animate-pulse rounded-full bg-sprout" />
          Đang suy nghĩ
        </p>
      )}
      {m.content && (
        <div className="prose-vpa prose-chat">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              table: ({ children }) => (
                <div className="overflow-x-auto">
                  <table>{children}</table>
                </div>
              ),
              a: ({ href, children }) => (
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {children}
                </a>
              ),
            }}
          >
            {m.content}
          </ReactMarkdown>
        </div>
      )}
      {m.error && (
        <p role="alert" className="mt-3 rounded-xl border border-rust/25 bg-rust-bg px-4 py-3 text-sm text-ink-2">
          {m.error}
        </p>
      )}
      {!streaming && (
        <div className="mt-2 -ml-2 flex flex-wrap items-center">
          {m.content && (
            <button onClick={() => copy(m.content)} className={act}>
              <IconCopy size={15} /> Chép
            </button>
          )}
          {onRetry && (
            <button onClick={onRetry} className={act}>
              <IconRefresh size={15} /> {m.error ? "Thử lại" : "Trả lời lại"}
            </button>
          )}
          <span className="px-2 text-[13px] text-muted">
            {[m.stopped && "Đã dừng", m.pasted && "Dán từ Claude", m.at && relativeTime(m.at)].filter(Boolean).join(", ")}
          </span>
        </div>
      )}
    </div>
  );
}

/** Chỗ dán câu trả lời từ claude.ai, để lưu cùng câu hỏi */
export function PasteAnswer({ onSave, onAgain }: { onSave: (text: string) => Promise<void>; onAgain: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSave(text);
        setBusy(false);
      }}
      className="rounded-2xl border border-line p-4"
    >
      <label className="block">
        <span className="font-semibold">Câu trả lời nằm bên trang Claude vừa mở</span>
        <span className="mt-1 mb-3 block text-sm text-muted">Muốn giữ câu trả lời trong văn phòng số thì chép rồi dán vào đây.</span>
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Dán câu trả lời của Claude"
          className={cx(inputCls, "resize-y")}
        />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" size="sm" variant="primary" busy={busy} disabled={!text.trim()}>
          Lưu câu trả lời
        </Button>
        <Button type="button" size="sm" onClick={onAgain}>
          Mở lại Claude
        </Button>
      </div>
    </form>
  );
}
