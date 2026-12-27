"use client";

import { useState } from "react";
import { IconEdit, IconPlus, IconSearch, IconTrash, IconX } from "../../icons";
import { Loading, cx } from "../../ui";
import { addDays, dayOf, todayISO } from "@/lib/time";
import type { AiChat } from "@/lib/types";

/** Bỏ dấu tiếng Việt để gõ không dấu vẫn tìm được */
function plain(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d");
}

function groupByTime(chats: AiChat[]): { label: string; items: AiChat[] }[] {
  const today = todayISO();
  const week = addDays(today, -7);
  const day = (c: AiChat) => dayOf(c.updatedAt);
  return [
    { label: "Hôm nay", items: chats.filter((c) => day(c) >= today) },
    { label: "7 ngày qua", items: chats.filter((c) => day(c) < today && day(c) >= week) },
    { label: "Trước đó", items: chats.filter((c) => day(c) < week) },
  ].filter((g) => g.items.length > 0);
}

export default function ChatList({
  chats,
  activeId,
  open,
  onClose,
  onOpen,
  onRename,
  onDelete,
}: {
  chats?: AiChat[];
  activeId: string | null;
  open: boolean;
  onClose: () => void;
  onOpen: (id: string | null) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (c: AiChat) => void;
}) {
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const found = (chats ?? []).filter((c) => plain(c.title).includes(plain(q.trim())));

  return (
    <>
      {open && <div className="absolute inset-0 z-10 bg-ink/25 lg:hidden" onClick={onClose} />}
      <aside
        aria-label="Danh sách trò chuyện"
        className={cx(
          "w-[280px] max-w-[86%] shrink-0 flex-col border-r border-line bg-water-2 lg:static lg:flex",
          open ? "anim-rise absolute inset-y-0 left-0 z-20 flex" : "hidden",
        )}
      >
        <div className="flex gap-1 p-3 pb-2">
          <button onClick={() => onOpen(null)} className="btn btn-secondary min-h-11 flex-1 px-4 text-[15px]">
            <IconPlus size={18} /> Trò chuyện mới
          </button>
          <button onClick={onClose} className="grid size-11 place-items-center rounded-[10px] text-ink-2 lg:hidden" aria-label="Đóng danh sách">
            <IconX size={20} />
          </button>
        </div>
        <label className="mx-3 mb-2 flex h-11 items-center gap-2 rounded-[10px] px-3 text-muted focus-within:bg-white focus-within:ring-2 focus-within:ring-sprout">
          <IconSearch size={17} />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm cuộc trò chuyện"
            aria-label="Tìm cuộc trò chuyện"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted"
          />
        </label>
        <nav aria-label="Các cuộc trò chuyện" className="scroll-thin flex-1 overflow-y-auto px-2 pb-3">
          {!chats && <Loading rows={4} />}
          {chats && found.length === 0 && (
            <p className="px-3 py-4 text-sm text-muted">{q.trim() ? "Không tìm thấy cuộc nào." : "Chưa có cuộc trò chuyện nào."}</p>
          )}
          {groupByTime(found).map((g) => (
            <div key={g.label} className="mb-3">
              <p className="px-3 py-1.5 text-[13px] font-semibold text-muted">{g.label}</p>
              <ul className="space-y-0.5">
                {g.items.map((c) => {
                  const on = c.id === activeId;
                  if (editing === c.id) {
                    return (
                      <li key={c.id}>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const t = String(new FormData(e.currentTarget).get("title") ?? "").trim();
                            if (t && t !== c.title) onRename(c.id, t);
                            setEditing(null);
                          }}
                        >
                          <input
                            name="title"
                            autoFocus
                            defaultValue={c.title}
                            maxLength={100}
                            aria-label="Tên cuộc trò chuyện"
                            onFocus={(e) => e.currentTarget.select()}
                            onBlur={(e) => e.currentTarget.form?.requestSubmit()}
                            onKeyDown={(e) => {
                              if (e.key !== "Escape") return;
                              e.currentTarget.value = c.title;
                              setEditing(null);
                            }}
                            className="h-11 w-full rounded-[10px] border-[1.5px] border-deep bg-white px-3 text-[15px] outline-none"
                          />
                        </form>
                      </li>
                    );
                  }
                  return (
                    <li key={c.id} className={cx("group flex items-center rounded-[10px]", on ? "bg-water" : "hover:bg-water/60")}>
                      <button
                        onClick={() => onOpen(c.id)}
                        aria-current={on ? "page" : undefined}
                        title={c.title}
                        className={cx("min-h-11 min-w-0 flex-1 truncate px-3 text-left text-[15px]", on && "font-semibold text-deep-2")}
                      >
                        {c.title}
                      </button>
                      <span className={cx("shrink-0 pr-1", on ? "flex" : "hidden group-focus-within:flex group-hover:flex")}>
                        <button onClick={() => setEditing(c.id)} className={rowBtn} aria-label={`Đổi tên ${c.title}`}>
                          <IconEdit size={16} />
                        </button>
                        <button onClick={() => onDelete(c)} className={rowBtn} aria-label={`Xoá ${c.title}`}>
                          <IconTrash size={16} />
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}

const rowBtn = "grid size-9 place-items-center rounded-lg text-muted hover:bg-white hover:text-ink";
