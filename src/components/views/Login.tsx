"use client";

import { use, useState } from "react";
import { browser } from "react-dom";
import { useRouter } from "next/navigation";
import { api } from "../client";
import { LogoFull, LogoMark } from "../Logo";
import { Avatar, Button, cx, inputCls } from "../ui";
import { PEOPLE, USER_IDS, type UserId } from "@/lib/types";

/** stay: đăng nhập xong ở lại trang đang mở, dùng khi trang khác hiện phần đăng nhập này */
export default function LoginView({ demo, stay }: { demo: boolean; stay?: boolean }) {
  use(browser("Trang đăng nhập chỉ hiển thị trên trình duyệt."));
  const router = useRouter();
  const [who, setWho] = useState<UserId | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (who) void enter(who);
  }

  async function enter(who: UserId) {
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/login", { method: "POST", body: { userId: who, password } });
      if (!stay) router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không đăng nhập được.");
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="relative flex flex-col justify-between overflow-hidden bg-water-2 px-6 py-8 sm:px-12 lg:py-14">
        <LogoFull className="relative z-10 h-auto w-[240px] sm:w-[340px]" />
        <div className="relative z-10 mt-8 lg:mt-0">
          <h1 className="max-w-md text-[30px] leading-[1.15] font-bold tracking-tight text-balance text-deep-2 sm:text-[42px]">
            Văn phòng số của Ban giám đốc
          </h1>
          <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-2 sm:mt-4">
            Giao việc, trình duyệt báo giá và hợp đồng, xếp lịch khảo sát, nhắc hạn nộp hồ sơ môi trường, và một trợ lý AI
            cho mỗi người.
          </p>
        </div>
        <p className="relative z-10 mt-10 hidden text-sm text-muted lg:block">Chỉ dành cho Giám đốc và Phó Giám đốc.</p>
        {/* Vòng xoáy lá của logo, phóng lớn làm nền */}
        <LogoMark
          size={560}
          className="pointer-events-none absolute -right-52 -bottom-56 hidden max-w-none opacity-[0.16] lg:block"
        />
      </section>

      <section className="flex items-center justify-center px-6 py-12 sm:px-12">
        <form onSubmit={submit} className="w-full max-w-md">
          <h2 className="text-xl font-semibold">{demo ? "Xem thử với vai trò nào?" : "Ai đang đăng nhập?"}</h2>
          <div className="mt-5 space-y-3">
            {USER_IDS.map((id) => {
              const p = PEOPLE[id];
              const on = who === id;
              return (
                <button
                  type="button"
                  key={id}
                  onClick={() => {
                    setWho(id);
                    setError("");
                    if (demo) void enter(id);
                  }}
                  disabled={demo && busy}
                  aria-pressed={on}
                  className={cx(
                    "flex w-full items-center gap-4 rounded-xl border bg-white px-4 py-3.5 text-left transition-colors",
                    on ? "border-deep ring-2 ring-water" : "border-line hover:border-deep-3/40",
                  )}
                >
                  <Avatar person={p} size={44} />
                  <span>
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-sm text-muted">{p.title}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {demo && (
            <p role="status" className="mt-4 text-sm text-ink-2">
              {error || (busy ? "Đang vào bản demo…" : "Bản demo với dữ liệu mẫu. Bấm vào một người để vào xem, không cần mật khẩu.")}
            </p>
          )}
          {who && !demo && (
            <div className="anim-rise mt-6">
              <label className="block">
                <span className="mb-1 block text-[13px] font-medium text-ink-2">Mật khẩu</span>
                <input
                  autoFocus
                  type="password"
                  autoComplete="current-password"
                  className={inputCls}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              {error && (
                <p role="alert" className="mt-2 text-sm text-rust">
                  {error}
                </p>
              )}
              <Button type="submit" variant="primary" busy={busy} disabled={!password} className="mt-4 w-full">
                {busy ? "Đang vào…" : `Vào văn phòng`}
              </Button>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
