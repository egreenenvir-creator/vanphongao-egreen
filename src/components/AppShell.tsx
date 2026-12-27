"use client";

import { createContext, use, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { browser } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import useSWR from "swr";
import { EGREEN_PAGE, openBeside } from "./claudeWindow";
import { api, fetcher } from "./client";
import {
  IconBell,
  IconCalc,
  IconCalendar,
  IconChat,
  IconFile,
  IconFolder,
  IconHome,
  IconLogout,
  IconMenu,
  IconReport,
  IconSearch,
  IconSettings,
  IconSpark,
  IconStamp,
  IconTasks,
  IconUsers,
  IconX,
} from "./icons";
import { LogoMark, LogoShort } from "./Logo";
import { Avatar, Toaster, cx } from "./ui";
import type { Approval, Calc, Client, MeResponse, OfficeDoc, Project, SummaryResponse, Task } from "@/lib/types";
import { CALC_KINDS } from "@/lib/calc";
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
  const px = (me.flags.demo ? 68 : 0) + (me.flags.defaultPassword ? 76 : 0) + (me.flags.storage === "tmp" ? 84 : 0);
  return { ["--banner" as string]: `${px}px` };
}

export function useSummary() {
  return useSWR<SummaryResponse>("/api/summary", fetcher, { refreshInterval: 15000 });
}

type NavItem = { label: string; icon: typeof IconHome; href?: string };

/** Mục chưa có href là phần sẽ làm sau, hiện chữ "Sắp có" */
const GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Hằng ngày",
    items: [
      { href: "/", label: "Tổng quan", icon: IconHome },
      { href: "/lich", label: "Lịch & nhắc hạn", icon: IconCalendar },
      { href: "/trao-doi", label: "Trao đổi", icon: IconChat },
    ],
  },
  {
    label: "Công việc",
    items: [
      { href: "/cong-viec", label: "Giao việc", icon: IconTasks },
      { href: "/du-an", label: "Dự án & hồ sơ", icon: IconFolder },
      { href: "/cong-cu", label: "Công cụ tính toán", icon: IconCalc },
      { href: "/trinh-ky", label: "Trình ký", icon: IconStamp },
      { href: "/tai-lieu", label: "Tài liệu & văn bản", icon: IconFile },
    ],
  },
  {
    label: "Kinh doanh & tài chính",
    items: [
      { href: "/khach-hang", label: "Khách hàng & hợp đồng", icon: IconUsers },
      { href: "/bao-cao", label: "Báo cáo", icon: IconReport },
    ],
  },
  {
    label: "Hỗ trợ",
    items: [
      { href: "/tro-ly-ai", label: "Trợ lý AI", icon: IconSpark },
      { href: "/cai-dat", label: "Cài đặt", icon: IconSettings },
    ],
  },
];

const TABS = [
  { href: "/", label: "Tổng quan", icon: IconHome },
  { href: "/cong-viec", label: "Giao việc", icon: IconTasks },
  { href: "/du-an", label: "Dự án", icon: IconFolder },
  { href: "/trinh-ky", label: "Trình ký", icon: IconStamp },
] as const;

const TITLES: Record<string, string> = {
  "/": "Tổng quan",
  "/du-an": "Dự án & hồ sơ",
  "/cong-viec": "Giao việc",
  "/trinh-ky": "Trình ký",
  "/lich": "Lịch & nhắc hạn",
  "/khach-hang": "Khách hàng & hợp đồng",
  "/tai-lieu": "Tài liệu & văn bản",
  "/cong-cu": "Công cụ tính toán",
  "/bao-cao": "Báo cáo",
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
        <LogoMark size={44} />
        <span className="text-sm font-medium text-ink-2">Đang mở văn phòng…</span>
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  use(browser("Văn phòng số cần đăng nhập nên chỉ hiển thị trên trình duyệt."));
  const { data: me } = useSWR<MeResponse>("/api/me", fetcher, { revalidateOnFocus: false });
  if (!me) return <Splash />;
  return (
    <MeContext.Provider value={me}>
      <Shell>{children}</Shell>
    </MeContext.Provider>
  );
}

const COLLAPSE_KEY = "vps-menu-thu-gon";

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function Shell({ children }: { children: ReactNode }) {
  const me = useMe();
  const path = usePathname();
  const { data: s } = useSummary();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [menuOpen, setMenuOpen] = useState(false);

  const badges: Record<string, number> = {
    "/cong-viec": s?.overdueCount ?? 0,
    "/trinh-ky": (s?.pendingForMe.length ?? 0) + (s?.needRevision.length ?? 0),
    "/trao-doi": s?.unreadMessages ?? 0,
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
    } catch {
      // Trình duyệt chặn lưu trữ: chỉ nhớ trong phiên này
    }
  }

  const iconBtn = "size-11 shrink-0 place-items-center rounded-[10px] text-white transition-colors hover:bg-white/15";

  return (
    <div className={cx("min-h-dvh pt-16", collapsed ? "lg:pl-[72px]" : "lg:pl-72")}>
      {/* Thanh trên */}
      <header className="on-deep fixed inset-x-0 top-0 brand-bg z-40 flex h-16 items-center gap-1 pr-3 text-white sm:gap-2 sm:pr-6">
        <Link
          href="/"
          onClick={() => setMenuOpen(false)}
          aria-label="Egreen, về trang Tổng quan"
          className={cx(
            "flex h-full shrink-0 items-center rounded-br-[22px] bg-white pr-4 pl-3 lg:rounded-none",
            collapsed ? "lg:w-[72px] lg:justify-center lg:px-0" : "lg:w-72 lg:px-6",
          )}
        >
          <LogoShort textClassName={collapsed ? "lg:hidden" : undefined} />
        </Link>
        <button
          onClick={toggleCollapsed}
          className={cx(iconBtn, "hidden lg:grid")}
          aria-label={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
          aria-expanded={!collapsed}
        >
          <IconMenu size={22} />
        </button>
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          // Điện thoại đã có nút "Tất cả" ở thanh dưới, nên ở đây chỉ cần nút đóng
          className={cx(iconBtn, "lg:hidden", menuOpen ? "grid" : "hidden sm:grid")}
          aria-label={menuOpen ? "Đóng menu" : "Mở menu"}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <IconX size={22} /> : <IconMenu size={22} />}
        </button>
        <span className="hidden text-[17px] font-semibold whitespace-nowrap sm:block">Văn phòng số</span>
        <span className="flex-1" />
        <div className="hidden w-full max-w-[380px] md:block">
          <Search />
        </div>
        <a
          href={EGREEN_PAGE}
          target="_blank"
          rel="noopener noreferrer"
          onClick={openBeside}
          title="Mở Claude cạnh app"
          aria-label="Mở Claude cạnh app"
          className={cx(
            "h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-[10px] text-[15px] font-semibold whitespace-nowrap text-white transition-colors hover:bg-white/15 lg:border lg:border-white/50 lg:px-3.5",
            menuOpen ? "hidden sm:flex" : "flex",
          )}
        >
          <IconSpark size={20} />
          <span className="hidden lg:inline">
            Mở Claude<span className="hidden xl:inline"> cạnh app</span>
          </span>
        </a>
        <Bell />
        <UserMenu />
      </header>

      {/* Menu trái (máy tính) */}
      <aside
        className={cx(
          "scroll-thin fixed top-16 bottom-0 left-0 z-30 hidden overflow-y-auto bg-menu lg:block",
          collapsed ? "w-[72px]" : "w-72",
        )}
      >
        <nav aria-label="Menu chính" className={collapsed ? "py-4" : "px-4 py-5"}>
          {collapsed ? <MenuRail path={path} badges={badges} /> : <MenuTree path={path} badges={badges} />}
        </nav>
      </aside>

      {/* Menu đầy đủ (điện thoại) */}
      {menuOpen && (
        <div className="anim-rise scroll-thin fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto bg-menu px-4 pt-4 pb-10 lg:hidden">
          <div className="mb-4 md:hidden">
            <Search onNavigate={() => setMenuOpen(false)} />
          </div>
          <nav aria-label="Menu chính">
            <MenuTree path={path} badges={badges} onNavigate={() => setMenuOpen(false)} />
          </nav>
        </div>
      )}

      {me.flags.demo && (
        <p className="border-b border-line bg-white px-4 py-3 text-sm text-ink-2 sm:px-8">
          <strong className="font-semibold text-deep-2">Bản demo.</strong> Khách hàng, số tiền và văn bản đều là ví dụ, tự làm mới mỗi ngày.
        </p>
      )}

      {(me.flags.defaultPassword || me.flags.storage === "tmp") && (
        <div className="px-4 py-3 sm:px-8">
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

      <main className="pb-28 lg:pb-10">
        {path === "/" ? (
          children
        ) : (
          <>
            <div className="bg-water px-4 py-3.5 sm:px-8 lg:py-5">
              <h1 className="text-[22px] leading-tight font-bold tracking-tight text-deep-2 lg:text-[30px]">
                {TITLES[path] ?? "Văn phòng số"}
              </h1>
            </div>
            <div className="mx-auto max-w-[1400px] px-4 pt-5 sm:px-8">{children}</div>
          </>
        )}
      </main>

      {/* Thanh điều hướng dưới (điện thoại) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
        aria-label="Menu dưới"
      >
        {TABS.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={isActive(path, href) ? "page" : undefined} className={tabCls}>
            <TabFace icon={<Icon size={20} />} label={label} on={isActive(path, href)} badge={badges[href] ?? 0} />
          </Link>
        ))}
        <button onClick={() => setMenuOpen(true)} className={tabCls}>
          <TabFace
            icon={<IconMenu size={20} />}
            label="Tất cả"
            on={!TABS.some((t) => isActive(path, t.href))}
            badge={badges["/trao-doi"]}
          />
        </button>
      </nav>
      <Toaster />
    </div>
  );
}

const tabCls = "flex min-h-13 flex-col items-center justify-center gap-0.5 text-xs";

function TabFace({ icon, label, on, badge }: { icon: ReactNode; label: string; on: boolean; badge: number }) {
  return (
    <>
      <span
        className={cx(
          "relative grid h-7 w-12 place-items-center rounded-full transition-colors",
          on ? "bg-water text-deep-2" : "text-muted",
        )}
      >
        {icon}
        {badge > 0 && (
          <span className="absolute -top-1 right-0 min-w-4 rounded-full bg-rust px-1 text-center text-[11px] leading-4 font-semibold text-white">
            {badge}
          </span>
        )}
      </span>
      <span className={on ? "font-semibold text-deep-2" : "text-muted"}>{label}</span>
    </>
  );
}

type MenuProps = { path: string; badges: Record<string, number>; onNavigate?: () => void };

function MenuTree({ path, badges, onNavigate }: MenuProps) {
  const base = "menu-item flex min-h-11 items-center gap-3 rounded-[10px] px-3 py-2 text-[15px] leading-snug";
  return (
    <div className="space-y-4">
      {GROUPS.map((g) => (
        <div key={g.label}>
          <p className="mb-1.5 px-1 text-[15px] font-bold">{g.label}</p>
          <ul className="ml-1.5 space-y-0.5 border-l border-stem pl-2">
            {g.items.map(({ href, label, icon: Icon }) => {
              if (!href) {
                return (
                  <li key={label} className="flex min-h-11 items-center gap-3 px-3 py-2 text-[15px] leading-snug text-muted">
                    <Icon size={19} />
                    <span className="flex-1">{label}</span>
                    <span className="text-xs whitespace-nowrap">Sắp có</span>
                  </li>
                );
              }
              const on = isActive(path, href);
              const badge = badges[href] ?? 0;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={on ? "page" : undefined}
                    className={cx(base, on ? "bg-deep font-semibold text-white" : "hover:bg-[#d5ebc1]")}
                  >
                    <Icon size={19} />
                    <span className="flex-1">{label}</span>
                    {badge > 0 && (
                      <span className="min-w-6 rounded-full bg-white px-1.5 py-0.5 text-center text-[13px] font-semibold text-deep-2">
                        {badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function MenuRail({ path, badges }: MenuProps) {
  return (
    <div className="divide-y divide-stem px-3">
      {GROUPS.map((g) => {
        const items = g.items.filter((i) => i.href);
        if (!items.length) return null;
        return (
          <ul key={g.label} className="space-y-0.5 py-2">
            {items.map(({ href, label, icon: Icon }) => {
              const on = isActive(path, href!);
              const badge = badges[href!] ?? 0;
              return (
                <li key={href}>
                  <Link
                    href={href!}
                    title={label}
                    aria-label={badge ? `${label}, ${badge} mục` : label}
                    aria-current={on ? "page" : undefined}
                    className={cx(
                      "relative grid h-11 w-12 place-items-center rounded-[10px] transition-colors",
                      on ? "bg-deep text-white" : "hover:bg-[#d5ebc1]",
                    )}
                  >
                    <Icon size={21} />
                    {badge > 0 && (
                      <span className="absolute top-0.5 right-0.5 min-w-4 rounded-full bg-rust px-1 text-center text-[11px] leading-4 font-semibold text-white">
                        {badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        );
      })}
    </div>
  );
}

function useOutsideClose(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, open, close]);
}

/* ---------------- Tìm nhanh việc, dự án, hồ sơ trình ký ---------------- */

/** Bỏ dấu tiếng Việt để gõ không dấu vẫn tìm được */
function plain(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replaceAll("đ", "d");
}

function Search({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const term = plain(q.trim());
  const on = open && term.length > 0;
  const { data: projects } = useSWR<Project[]>(on ? "/api/projects" : null, fetcher);
  const { data: tasks } = useSWR<Task[]>(on ? "/api/tasks" : null, fetcher);
  const { data: approvals } = useSWR<Approval[]>(on ? "/api/approvals" : null, fetcher);
  const { data: clients } = useSWR<Client[]>(on ? "/api/clients" : null, fetcher);
  const { data: documents } = useSWR<OfficeDoc[]>(on ? "/api/documents" : null, fetcher);
  const { data: calcs } = useSWR<Calc[]>(on ? "/api/calcs" : null, fetcher);
  const [close] = useState(() => () => setOpen(false));
  useOutsideClose(ref, on, close);

  const loading = !projects || !tasks || !approvals || !clients || !documents || !calcs;
  const hits = !on
    ? []
    : [
        ...(clients ?? []).map((c) => ({ id: c.id, kind: "Khách hàng", title: c.name, sub: c.industry || c.code, text: `${c.code} ${c.name} ${c.contacts.map((x) => x.name).join(" ")}`, href: `/khach-hang?mo=${c.id}` })),
        ...(projects ?? []).map((p) => ({ id: p.id, kind: "Dự án", title: p.name, sub: p.client || p.code, text: `${p.code} ${p.name} ${p.client}`, href: `/du-an?mo=${p.id}` })),
        ...(approvals ?? []).map((a) => ({ id: a.id, kind: "Trình ký", title: a.title, sub: a.partner || a.code, text: `${a.code} ${a.title} ${a.partner ?? ""}`, href: `/trinh-ky?mo=${a.id}` })),
        ...(documents ?? []).map((d) => ({ id: d.id, kind: "Tài liệu", title: d.title, sub: d.number || d.party || "", text: `${d.number ?? ""} ${d.title} ${d.party ?? ""}`, href: `/tai-lieu?mo=${d.id}` })),
        ...(calcs ?? []).map((c) => ({ id: c.id, kind: "Bản tính", title: c.name, sub: CALC_KINDS[c.kind].name, text: c.name, href: `/cong-cu?mo=${c.id}` })),
        ...(tasks ?? []).map((t) => ({ id: t.id, kind: "Công việc", title: t.title, sub: PEOPLE[t.assigneeId].title, text: t.title, href: `/cong-viec?mo=${t.id}` })),
      ]
        .filter((h) => plain(h.text).includes(term))
        .slice(0, 8);

  function done() {
    setQ("");
    setOpen(false);
    onNavigate?.();
  }

  return (
    <div className="relative" ref={ref}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (!hits[0]) return;
          router.push(hits[0].href);
          done();
        }}
      >
        <label className="flex h-11 items-center gap-2.5 rounded-[10px] bg-white px-3.5 text-muted focus-within:ring-3 focus-within:ring-sprout">
          <IconSearch size={18} />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder="Tìm việc, khách, hồ sơ"
            aria-label="Tìm việc, khách hàng, hồ sơ, tài liệu"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted"
          />
        </label>
      </form>
      {on && (
        <div className="anim-rise absolute inset-x-0 z-50 mt-2 overflow-hidden rounded-xl border border-line bg-white text-ink shadow-[0_18px_50px_-20px_rgba(31,58,27,.45)]">
          {hits.length === 0 ? (
            <p className="px-4 py-4 text-sm text-muted" role="status">
              {loading ? "Đang tìm…" : "Không tìm thấy mục nào khớp."}
            </p>
          ) : (
            <ul className="scroll-thin max-h-[60vh] overflow-y-auto py-1">
              {hits.map((h) => (
                <li key={h.kind + h.id}>
                  <Link href={h.href} onClick={done} className="flex items-center gap-3 px-4 py-2.5 hover:bg-water-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{h.title}</span>
                      <span className="block truncate text-xs text-muted">{h.sub}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted">{h.kind}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const me = useMe();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [close] = useState(() => () => setOpen(false));
  useOutsideClose(ref, open, close);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  const row = "flex min-h-11 w-full items-center gap-2.5 px-4 text-sm font-medium hover:bg-water-2";
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        aria-label={`Tài khoản ${me.user.name}`}
        aria-expanded={open}
        className="grid size-11 place-items-center rounded-full"
      >
        <Avatar person={me.user} size={36} />
      </button>
      {open && (
        <div className="anim-rise absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-white text-ink shadow-[0_18px_50px_-20px_rgba(31,58,27,.45)]">
          <div className="border-b border-line-2 px-4 py-3">
            <p className="text-sm font-semibold">{me.user.name}</p>
            <p className="text-xs text-muted">{me.user.title}</p>
          </div>
          <Link href="/cai-dat" onClick={close} className={row}>
            <IconSettings size={17} /> Cài đặt
          </Link>
          <button onClick={logout} className={row}>
            <IconLogout size={17} /> Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}

function Bell() {
  const { data: s, mutate } = useSummary();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unread = s?.unreadActivity ?? 0;

  const [close] = useState(() => () => setOpen(false));
  useOutsideClose(ref, open, close);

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
        className="relative grid size-11 place-items-center rounded-[10px] text-white transition-colors hover:bg-white/15"
        aria-label={unread ? `Thông báo, ${unread} mới` : "Thông báo"}
        aria-expanded={open}
      >
        <IconBell size={22} />
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 min-w-4 rounded-full bg-rust px-1 text-[10px] leading-4 font-semibold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="anim-rise absolute -right-12 z-50 mt-2 w-[min(92vw,380px)] rounded-xl border border-line bg-white text-ink shadow-[0_18px_50px_-20px_rgba(31,58,27,.45)] sm:right-0">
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
