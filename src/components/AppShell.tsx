"use client";

import { createContext, use, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { browser } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import useSWR from "swr";
import { api, fetcher } from "./client";
import {
  IconBell,
  IconCalendar,
  IconChat,
  IconDrop,
  IconFolder,
  IconHome,
  IconLogout,
  IconSettings,
  IconSpark,
  IconStamp,
  IconTasks,
} from "./icons";
import { Avatar, Toaster, cx } from "./ui";
import type { MeResponse, SummaryResponse } from "@/lib/types";
import { PEOPLE } from "@/lib/types";
import { relativeTime } from "@/lib/time";

const MeContext = createContext<MeResponse | null>(null);

export function useMe(): MeResponse {
  const me = useContext(MeContext);
  if (!me) throw new Error("useMe phải dùng bên trong AppShell");
  return me;
}

/** Chiều cao các dòng cảnh báo phía trên nội dung, để khung chat vừa màn hình */
export function useBannerOffset(): React.CSSProperties {
  const me = useMe();
  const px = (me.flags.defaultPassword ? 76 : 0) + (me.flags.storage === "tmp" ? 84 : 0);
  return { ["--banner" as string]: `${px}px` };
}

export function useSummary() {
  return useSWR<SummaryResponse>("/api/summary", fetcher, { refreshInterval: 15000 });
}

const NAV = [
  { href: "/", label: "Tổng quan", icon: IconHome },
  { href: "/du-an", label: "Dự án", icon: IconFolder },
  { href: "/cong-viec", label: "Công việc", icon: IconTasks },
  { href: "/trinh-ky", label: "Trình ký", icon: IconStamp },
  { href: "/lich", label: "Lịch", icon: IconCalendar },
  { href: "/trao-doi", label: "Trao đổi", icon: IconChat },
  { href: "/tro-ly-ai", label: "Trợ lý AI", icon: IconSpark },
] as const;

const TITLES: Record<string, string> = {
  "/": "Tổng quan",
  "/du-an": "Dự án & hồ sơ",
  "/cong-viec": "Công việc",
  "/trinh-ky": "Trình ký",
  "/lich": "Lịch & nhắc hạn",
  "/trao-doi": "Trao đổi",
  "/tro-ly-ai": "Trợ lý AI",
  "/cai-dat": "Cài đặt",
};

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

export function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center bg-paper">
      <div className="flex items-center gap-3 text-deep">
        <span className="grid size-10 place-items-center rounded-xl bg-deep text-water">
          <IconDrop size={22} />
        </span>
        <span className="text-sm font-medium text-ink-2">Đang mở văn phòng…</span>
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  use(browser("Văn phòng ảo cần đăng nhập nên chỉ hiển thị trên trình duyệt."));
  const { data: me } = useSWR<MeResponse>("/api/me", fetcher, { revalidateOnFocus: false });
  if (!me) return <Splash />;
  return (
    <MeContext.Provider value={me}>
      <Shell>{children}</Shell>
    </MeContext.Provider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const me = useMe();
  const path = usePathname();
  const router = useRouter();
  const { data: s } = useSummary();

  const badges: Record<string, number> = {
    "/cong-viec": s?.overdueCount ?? 0,
    "/trinh-ky": (s?.pendingForMe.length ?? 0) + (s?.needRevision.length ?? 0),
    "/trao-doi": s?.unreadMessages ?? 0,
  };

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Thanh điều hướng bên trái (máy tính) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-deep text-white lg:flex">
        <div className="flex items-center gap-3 px-5 pt-6 pb-7">
          <span className="grid size-9 place-items-center rounded-xl bg-water text-deep">
            <IconDrop size={20} />
          </span>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold tracking-tight">Egreen</div>
            <div className="text-[13px] text-water/80">Văn phòng ảo</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3" aria-label="Điều hướng chính">
          {NAV.map(({ href, label, icon: Icon }) => {
            const on = isActive(path, href);
            const badge = badges[href] ?? 0;
            return (
              <Link
                key={href}
                href={href}
                aria-current={on ? "page" : undefined}
                className={cx(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] transition-colors",
                  on ? "bg-white/12 font-medium text-white" : "text-white/75 hover:bg-white/6 hover:text-white",
                )}
              >
                <Icon size={19} />
                <span className="flex-1">{label}</span>
                {badge > 0 && (
                  <span className="min-w-5 rounded-full bg-[#f2c66d] px-1.5 text-center text-xs font-semibold text-deep-2">
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <Avatar person={me.user} size={36} />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-sm font-medium">{me.user.name}</div>
              <div className="text-xs text-water/75">{me.user.title}</div>
            </div>
          </div>
          <div className="mt-1 flex gap-1">
            <Link
              href="/cai-dat"
              className={cx(
                "flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm text-white/80 hover:bg-white/6 hover:text-white",
                path.startsWith("/cai-dat") && "bg-white/12 text-white",
              )}
            >
              <IconSettings size={16} /> Cài đặt
            </Link>
            <button
              onClick={logout}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm text-white/80 hover:bg-white/6 hover:text-white"
            >
              <IconLogout size={16} /> Đăng xuất
            </button>
          </div>
        </div>
      </aside>

      {/* Thanh trên */}
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <span className="grid size-8 place-items-center rounded-lg bg-deep text-water lg:hidden">
            <IconDrop size={17} />
          </span>
          <h1 className="flex-1 truncate text-[17px] font-semibold tracking-tight">
            {TITLES[path] ?? "Văn phòng ảo"}
          </h1>
          <Bell />
          <Link href="/cai-dat" className="lg:hidden" aria-label="Cài đặt tài khoản">
            <Avatar person={me.user} size={32} />
          </Link>
        </div>
      </header>

      {(me.flags.defaultPassword || me.flags.storage === "tmp") && (
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
          {me.flags.defaultPassword && (
            <p className="rounded-lg border border-amber/25 bg-amber-bg px-4 py-2.5 text-sm text-ink-2">
              Tài khoản đang dùng mật khẩu mặc định.{" "}
              <Link href="/cai-dat" className="font-medium text-amber underline">
                Đổi mật khẩu
              </Link>{" "}
              trước khi dùng thật.
            </p>
          )}
          {me.flags.storage === "tmp" && (
            <p className="mt-2 rounded-lg border border-rust/25 bg-rust-bg px-4 py-2.5 text-sm text-ink-2">
              Dữ liệu đang lưu tạm và sẽ mất khi máy chủ khởi động lại. Gắn Upstash Redis cho dự án trên Vercel theo
              hướng dẫn trong README.
            </p>
          )}
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 pt-5 pb-28 sm:px-6 lg:pb-12">{children}</main>

      {/* Thanh điều hướng dưới (điện thoại) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-7 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Điều hướng chính"
      >
        {NAV.map(({ href, label, icon: Icon }) => {
          const on = isActive(path, href);
          const badge = badges[href] ?? 0;
          return (
            <Link
              key={href}
              href={href}
              aria-current={on ? "page" : undefined}
              className={cx(
                "relative flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[10.5px]",
                on ? "font-semibold text-deep" : "text-muted",
              )}
            >
              <Icon size={21} />
              <span className="max-w-full truncate">{label}</span>
              {badge > 0 && (
                <span className="absolute top-1 left-1/2 ml-2 min-w-4 rounded-full bg-rust px-1 text-center text-[10px] leading-4 font-semibold text-white">
                  {badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <Toaster />
    </div>
  );
}

function Bell() {
  const { data: s, mutate } = useSummary();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unread = s?.unreadActivity ?? 0;

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      await api("/api/activity/seen", { method: "POST" }).catch(() => {});
      void mutate();
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={toggle}
        className="relative grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-line-2"
        aria-label={unread ? `Thông báo, ${unread} mới` : "Thông báo"}
        aria-expanded={open}
      >
        <IconBell size={20} />
        {unread > 0 && (
          <span className="absolute top-1 right-1 min-w-4 rounded-full bg-rust px-1 text-[10px] leading-4 font-semibold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="anim-rise absolute right-0 z-40 mt-2 w-[min(92vw,380px)] rounded-xl border border-line bg-white shadow-[0_18px_50px_-20px_rgba(10,58,52,.45)]">
          <div className="border-b border-line-2 px-4 py-3 text-sm font-semibold">Hoạt động gần đây</div>
          <ul className="scroll-thin max-h-[60vh] overflow-y-auto py-1">
            {(s?.activity ?? []).length === 0 && (
              <li className="px-4 py-6 text-sm text-muted">Chưa có hoạt động nào.</li>
            )}
            {(s?.activity ?? []).map((a) => (
              <li key={a.id}>
                <Link
                  href={a.link}
                  onClick={() => setOpen(false)}
                  className="flex gap-3 px-4 py-2.5 hover:bg-water-2"
                >
                  <Avatar person={PEOPLE[a.actorId]} size={26} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-snug text-ink">{a.text}</span>
                    <span className="text-xs text-muted">{relativeTime(a.createdAt)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
