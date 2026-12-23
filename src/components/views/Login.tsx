"use client";

import { use, useState } from "react";
import { browser } from "react-dom";
import { useRouter } from "next/navigation";
import { api } from "../client";
import { IconLeaf } from "../icons";
import { Avatar, Button, cx, inputCls } from "../ui";
import { PEOPLE, USER_IDS, type UserId } from "@/lib/types";

export default function LoginView() {
  use(browser("Trang đăng nhập chỉ hiển thị trên trình duyệt."));
  const router = useRouter();
  const [who, setWho] = useState<UserId | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!who) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/login", { method: "POST", body: { userId: who, password } });
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không đăng nhập được.");
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="relative flex flex-col justify-between overflow-hidden bg-deep px-8 py-10 text-white sm:px-12 lg:py-14">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-water text-deep">
            <IconLeaf size={22} />
          </span>
          <span className="text-lg font-semibold tracking-tight">Egreen</span>
        </div>
        <div className="relative z-10 mt-12 lg:mt-0">
          <h1 className="max-w-md text-[34px] leading-[1.15] font-semibold tracking-tight sm:text-[42px]">
            Văn phòng số của Ban giám đốc
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-water/85">
            Giao việc, trình ký báo giá và hợp đồng, xếp lịch khảo sát, nhắc hạn nộp hồ sơ môi trường, và một trợ lý AI
            cho mỗi người.
          </p>
        </div>
        <p className="relative z-10 mt-10 text-xs text-water/60">Chỉ dành cho Giám đốc và Phó Giám đốc.</p>
        {/* Các đường mực nước */}
        <svg
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-48 w-full text-water/10"
          viewBox="0 0 600 200"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0 80 C 100 60, 200 100, 300 80 S 500 60, 600 80 V200 H0 Z" fill="currentColor" />
          <path d="M0 120 C 120 100, 220 140, 330 118 S 520 100, 600 120 V200 H0 Z" fill="currentColor" />
          <path d="M0 160 C 140 145, 260 175, 360 158 S 540 145, 600 160 V200 H0 Z" fill="currentColor" />
        </svg>
      </section>

      <section className="flex items-center justify-center px-6 py-12 sm:px-12">
        <form onSubmit={submit} className="w-full max-w-md">
          <h2 className="text-xl font-semibold">Ai đang đăng nhập?</h2>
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
                  }}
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

          {who && (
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
