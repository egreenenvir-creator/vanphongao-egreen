"use client";

import { useEffect, type ReactNode, type ButtonHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { IconX } from "./icons";
import { useToasts } from "./client";
import { PEOPLE, USER_IDS, type Person, type UserId } from "@/lib/types";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/* ---------------- Ảnh đại diện ---------------- */

export function Avatar({ person, size = 32, ring }: { person: Person; size?: number; ring?: boolean }) {
  return (
    <span
      title={`${person.name} – ${person.title}`}
      className={cx(
        "inline-grid shrink-0 place-items-center rounded-full font-semibold text-white select-none",
        ring && "ring-2 ring-white",
      )}
      style={{ width: size, height: size, background: person.color, fontSize: size * 0.38 }}
    >
      {person.initials}
    </span>
  );
}

export function PersonTag({ id, withTitle = true }: { id: UserId; withTitle?: boolean }) {
  const p = PEOPLE[id];
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-ink-2">
      <span className="inline-block size-2 rounded-full" style={{ background: p.color }} />
      {withTitle ? p.title : p.name}
    </span>
  );
}

/* ---------------- Nút ---------------- */

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "quiet-danger";
  size?: "sm" | "md";
  icon?: ReactNode;
};

export function Button({ variant = "secondary", size = "md", icon, className, children, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-2.5 text-[13px]" : "h-10 px-3.5 text-sm",
        variant === "primary" && "bg-deep text-white hover:bg-deep-3",
        variant === "secondary" && "border border-line bg-white text-ink hover:border-deep-3/40 hover:bg-water-2",
        variant === "ghost" && "text-ink-2 hover:bg-line-2",
        variant === "danger" && "bg-rust text-white hover:bg-rust/90",
        variant === "quiet-danger" && "text-rust hover:bg-rust-bg",
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

/* ---------------- Trường nhập ---------------- */

export const inputBase =
  "rounded-lg border border-line bg-white px-3 py-2 text-[15px] text-ink placeholder:text-muted/70 focus:border-deep-3 focus:outline-none focus:ring-2 focus:ring-water";
export const inputCls = `w-full ${inputBase}`;

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1 block text-[13px] font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

/** Chọn một trong hai lãnh đạo */
export function PersonPicker({
  value,
  onChange,
  exclude,
}: {
  value: UserId;
  onChange: (v: UserId) => void;
  exclude?: UserId;
}) {
  const ids = USER_IDS.filter((id) => id !== exclude);
  return (
    <div className="flex gap-2">
      {ids.map((id) => {
        const p = PEOPLE[id];
        const on = value === id;
        return (
          <button
            type="button"
            key={id}
            onClick={() => onChange(id)}
            aria-pressed={on}
            className={cx(
              "flex flex-1 items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors",
              on ? "border-deep bg-water-2" : "border-line bg-white hover:bg-water-2",
            )}
          >
            <Avatar person={p} size={26} />
            <span className="min-w-0">
              <span className="block truncate font-medium">{p.name}</span>
              <span className="block text-xs text-muted">{p.title}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Hộp thoại & ngăn chi tiết ---------------- */

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", h);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/35 sm:items-center sm:p-6" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className="anim-rise flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-[0_20px_60px_-20px_rgba(10,58,52,.45)] sm:max-w-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-line-2 px-5 py-3.5">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-muted hover:bg-line-2" aria-label="Đóng">
            <IconX />
          </button>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line-2 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-40 flex justify-end bg-ink/25" onMouseDown={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
        className="anim-rise flex h-full w-full flex-col bg-white shadow-[-20px_0_60px_-30px_rgba(10,58,52,.5)] sm:max-w-[520px]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line-2 px-5 py-4">
          <div className="min-w-0 flex-1">{title}</div>
          <button onClick={onClose} className="rounded-md p-1 text-muted hover:bg-line-2" aria-label="Đóng">
            <IconX />
          </button>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line-2 px-5 py-3">{footer}</div>}
      </aside>
    </div>,
    document.body,
  );
}

/* ---------------- Nhãn trạng thái ---------------- */

export type Tone = "neutral" | "deep" | "leaf" | "amber" | "rust" | "water";

export function Chip({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        tone === "neutral" && "bg-line-2 text-ink-2",
        tone === "deep" && "bg-deep text-white",
        tone === "leaf" && "bg-[#e3f1e8] text-leaf",
        tone === "amber" && "bg-amber-bg text-amber",
        tone === "rust" && "bg-rust-bg text-rust",
        tone === "water" && "bg-water text-deep",
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ---------------- Trạng thái rỗng & đang tải ---------------- */

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-line px-5 py-6">
      <p className="font-medium text-ink">{title}</p>
      {text && <p className="max-w-prose text-sm text-muted">{text}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Đang tải">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-lg bg-line-2" />
      ))}
    </div>
  );
}

/* ---------------- Toast ---------------- */

export function Toaster() {
  const list = useToasts();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6">
      {list.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cx(
            "anim-rise pointer-events-auto max-w-md rounded-lg px-4 py-2.5 text-sm font-medium shadow-lg",
            t.tone === "ok" ? "bg-deep-2 text-white" : "bg-rust text-white",
          )}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
