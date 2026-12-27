"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, toastError } from "../client";
import { LogoFull } from "../Logo";
import { Avatar, Button, Toaster } from "../ui";
import type { Person } from "@/lib/types";

export interface ConnectRequest {
  redirectUri: string;
  challenge: string;
  state?: string;
  resource?: string;
}

/** Trang hỏi người dùng có cho tài khoản Claude đọc dữ liệu văn phòng không */
export default function ConnectClaude({ user, request }: { user?: Person; request?: ConnectRequest }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);

  async function answer(allow: boolean) {
    setBusy(allow ? "yes" : "no");
    try {
      const { url } = await api<{ url: string }>("/api/oauth/approve", { method: "POST", body: { ...request, allow } });
      window.location.assign(url);
    } catch (e) {
      toastError(e);
      setBusy(null);
    }
  }

  async function other() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.refresh();
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-water-2 px-4 py-10">
      <div className="w-full max-w-lg">
        <LogoFull className="mx-auto mb-6 h-auto w-[220px]" />
        <div className="rounded-2xl border border-line bg-white p-6 sm:p-8">
          {!user || !request ? (
            <>
              <h1 className="text-2xl font-bold tracking-tight text-deep-2">Chưa có yêu cầu kết nối</h1>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
                Trang này mở ra khi bạn thêm Văn phòng số vào claude.ai. Xem các bước ở mục Cài đặt, phần Kết nối với Claude.
              </p>
              <a href="/cai-dat" className="btn btn-primary mt-5 h-11 px-5 text-[15px]">
                Mở Cài đặt
              </a>
            </>
          ) : (
            <>
              <h1 className="text-2xl leading-tight font-bold tracking-tight text-balance text-deep-2">
                Cho Claude đọc dữ liệu Văn phòng số?
              </h1>
              <div className="mt-5 flex items-center gap-3 rounded-xl bg-water-2 px-4 py-3">
                <Avatar person={user} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{user.name}</p>
                  <p className="text-sm text-muted">Kết nối về {new URL(request.redirectUri).host}</p>
                </div>
                <button onClick={other} className="min-h-11 shrink-0 text-sm font-medium text-deep underline">
                  Đổi người
                </button>
              </div>
              <p className="mt-5 font-semibold">Claude sẽ xem được</p>
              <p className="mt-1 text-[15px] leading-relaxed text-ink-2">
                Công việc, dự án, khách hàng, báo giá và số tiền, trình duyệt, lịch, tài liệu, bảng tin. Dữ liệu Claude đọc được gửi tới
                Anthropic để trả lời câu hỏi của bạn.
              </p>
              <p className="mt-4 font-semibold">Claude không làm được</p>
              <p className="mt-1 text-[15px] leading-relaxed text-ink-2">
                Sửa, xoá, duyệt hồ sơ, xem tin nhắn riêng hoặc mật khẩu.
              </p>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
                <Button variant="primary" busy={busy === "yes"} disabled={busy !== null} onClick={() => void answer(true)} className="min-h-11 flex-1">
                  Cho phép đọc
                </Button>
                <Button busy={busy === "no"} disabled={busy !== null} onClick={() => void answer(false)} className="min-h-11 flex-1">
                  Không cho phép
                </Button>
              </div>
              <p className="mt-4 text-sm text-muted">Ngắt kết nối bất cứ lúc nào ở mục Cài đặt.</p>
            </>
          )}
        </div>
      </div>
      <Toaster />
    </main>
  );
}
