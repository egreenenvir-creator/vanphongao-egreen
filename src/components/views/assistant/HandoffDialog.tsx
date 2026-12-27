"use client";

import { useState, type MouseEvent } from "react";
import useSWR from "swr";
import { fetcher, toast } from "../../client";
import { Loading, Modal, cx } from "../../ui";

type Context = { instructions: string; sections: { key: string; label: string; text: string }[] };

/** Trang trò chuyện Egreen trên claude.ai: Claude trả lời bằng tài khoản của người đang mở. Trang chỉ chủ tài khoản mở được. */
const EGREEN_PAGE = "https://claude.ai/artifact/Pjg17Va1aDHEoufJfNWdJq";
const CLAUDE_URL = "https://claude.ai/new";
const PICK_KEY = "vps-tro-ly-gui-kem";

function readPicked(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(PICK_KEY) ?? "null");
    if (Array.isArray(v)) return v.filter((x) => typeof x === "string");
  } catch {
    // Chưa từng chọn hoặc trình duyệt chặn lưu trữ
  }
  return ["tasks", "events"];
}

/** Chép ngay trong lúc bấm, trước khi trình duyệt chuyển sang thẻ mới */
function copyNow(text: string): boolean {
  const el = document.createElement("textarea");
  el.value = text;
  el.readOnly = true;
  el.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  document.body.append(el);
  el.select();
  el.setSelectionRange(0, text.length);
  let done = false;
  try {
    done = document.execCommand("copy");
  } catch {
    done = false;
  }
  el.remove();
  return done;
}

/** Xem trước và mang câu hỏi sang claude.ai. Không gửi gì đi tự động. */
export default function HandoffDialog({
  question,
  onClose,
  onSent,
}: {
  question: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const { data, error } = useSWR<Context>("/api/ai/context", fetcher, { revalidateOnFocus: false });
  const [picked, setPicked] = useState(readPicked);

  const chosen = (data?.sections ?? []).filter((s) => picked.includes(s.key));
  const text = data
    ? [
        // Dòng đầu và tiêu đề câu hỏi là dấu để trang Trợ lý Egreen nhận ra khi dán
        `[Văn phòng số Egreen]\n${data.instructions}`,
        chosen.length ? `# Dữ liệu văn phòng\n${chosen.map((s) => s.text).join("\n")}` : "# Dữ liệu văn phòng\n(không gửi kèm)",
        `# Câu hỏi của người dùng\n${question}`,
      ].join("\n\n")
    : "";

  function toggle(key: string) {
    const next = picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key];
    setPicked(next);
    try {
      localStorage.setItem(PICK_KEY, JSON.stringify(next));
    } catch {
      // Chỉ nhớ trong lần mở này
    }
  }

  /** Hai nút cùng chép nội dung rồi mở thẻ mới, chỉ khác nơi đến */
  const link = (done: string) => ({
    target: "_blank",
    rel: "noopener noreferrer",
    "aria-disabled": !data,
    onClick: (e: MouseEvent) => {
      if (!data) return e.preventDefault();
      if (!copyNow(text)) {
        e.preventDefault();
        toast("Trình duyệt không cho chép tự động. Bôi đen phần xem trước để chép.", "error");
        return;
      }
      toast(done);
      onSent();
      onClose();
    },
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Hỏi Claude"
      footer={
        <>
          <a href={CLAUDE_URL} {...link("Đã chép. Dán vào ô chat của Claude rồi gửi.")} className={cx("btn btn-secondary min-h-11 px-4 text-[15px]", !data && "opacity-50")}>
            Dùng claude.ai thường
          </a>
          <a href={EGREEN_PAGE} {...link("Đã chép. Dán vào trang Trợ lý Egreen là Claude trả lời ngay.")} className={cx("btn btn-primary min-h-11 px-5 text-[15px]", !data && "opacity-50")}>
            Chép và mở Claude
          </a>
        </>
      }
    >
      <p className="text-[15px]">Bấm <strong>Chép và mở Claude</strong>, rồi dán vào trang vừa mở (Ctrl+V, trên điện thoại thì nhấn giữ ô chat rồi chọn Dán). Claude trả lời ngay ở đó và bạn nhắn tiếp được.</p>

      {error && <p className="mt-4 rounded-xl bg-rust-bg px-4 py-3 text-sm">Không tải được dữ liệu văn phòng. Đóng rồi thử lại.</p>}
      {!data && !error && (
        <div className="mt-4">
          <Loading rows={2} />
        </div>
      )}
      {data && (
        <>
          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">Dữ liệu gửi kèm</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {data.sections.map((s) => {
                const on = picked.includes(s.key);
                return (
                  <label
                    key={s.key}
                    className={cx(
                      "flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium has-focus-visible:ring-3 has-focus-visible:ring-sprout",
                      on ? "border-deep bg-water text-deep-2" : "border-line text-ink-2 hover:bg-water-2",
                    )}
                  >
                    <input type="checkbox" checked={on} onChange={() => toggle(s.key)} className="size-4 accent-deep" />
                    {s.label}
                  </label>
                );
              })}
            </div>
            <p className="mt-2 text-[13px] text-muted">
              Dự án, Trình ký, Khách hàng &amp; báo giá có thể kèm tên khách và số tiền. Chỉ chọn mục thật sự cần.
            </p>
          </fieldset>
          <p id="xem-truoc" className="mt-5 text-sm font-semibold">
            Nội dung sẽ chép
          </p>
          <pre
            tabIndex={0}
            aria-labelledby="xem-truoc"
            className="scroll-thin mt-2 max-h-56 overflow-y-auto rounded-xl border border-line bg-paper p-3 font-sans text-[13px] leading-relaxed wrap-anywhere whitespace-pre-wrap text-ink-2"
          >
            {text}
          </pre>
        </>
      )}
    </Modal>
  );
}
