"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import { useMe } from "../AppShell";
import { api, toast, toastError } from "../client";
import { IconDownload, IconLogout } from "../icons";
import ClaudeAccess from "./ClaudeAccess";
import TelegramDemo from "./TelegramDemo";
import { Avatar, Button, Chip, Field, inputCls } from "../ui";

const STORAGE_TEXT = {
  file: {
    label: "Lưu trên máy chủ",
    tone: "leaf" as const,
    text: "Dữ liệu nằm trong file .data/vanphongao.json trên máy đang chạy app. Nên sao lưu định kỳ.",
  },
  redis: {
    label: "Upstash Redis",
    tone: "leaf" as const,
    text: "Dữ liệu lưu trên Redis đám mây, dùng chung khi truy cập từ máy tính và điện thoại.",
  },
  tmp: {
    label: "Lưu tạm",
    tone: "rust" as const,
    text: "Dữ liệu sẽ mất khi Vercel khởi động lại máy chủ. Gắn Upstash Redis cho dự án theo README.",
  },
};

export default function SettingsView() {
  const me = useMe();
  const router = useRouter();
  const [f, setF] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const storage = STORAGE_TEXT[me.flags.storage];

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (f.next !== f.confirm) {
      toast("Mật khẩu nhập lại không khớp.", "error");
      return;
    }
    setBusy(true);
    try {
      await api("/api/account/password", { method: "POST", body: { current: f.current, next: f.next } });
      toast("Đã đổi mật khẩu");
      setF({ current: "", next: "", confirm: "" });
      void mutate("/api/me");
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  async function resetDemo() {
    try {
      await api("/api/demo/reset", { method: "POST" });
      await mutate(() => true);
      toast("Đã đặt lại dữ liệu mẫu");
    } catch (e) {
      toastError(e);
    }
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  }

  return (
    <div className="grid max-w-4xl grid-cols-1 gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-line bg-white p-5">
        <div className="flex items-center gap-4">
          <Avatar person={me.user} size={56} />
          <div>
            <p className="text-lg font-semibold">{me.user.name}</p>
            <p className="text-sm text-muted">{me.user.title}, Công ty Egreen</p>
          </div>
        </div>
        {me.flags.demo ? (
          <div className="mt-6">
            <h2 className="text-[17px] font-bold text-deep-2">Bản demo</h2>
            <p className="mt-1 text-sm text-muted">
              Thêm, sửa, duyệt thoải mái. Muốn quay về như ban đầu thì đặt lại dữ liệu mẫu.
            </p>
            <Button className="mt-3" onClick={resetDemo}>
              Đặt lại dữ liệu mẫu
            </Button>
          </div>
        ) : (
        <form onSubmit={changePassword} className="mt-6 space-y-3">
          <h2 className="text-[17px] font-bold text-deep-2">Đổi mật khẩu</h2>
          <Field label="Mật khẩu hiện tại">
            <input
              type="password"
              autoComplete="current-password"
              className={inputCls}
              value={f.current}
              onChange={(e) => setF({ ...f, current: e.target.value })}
            />
          </Field>
          <Field label="Mật khẩu mới" hint="Ít nhất 8 ký tự. Các thiết bị khác sẽ phải đăng nhập lại.">
            <input
              type="password"
              autoComplete="new-password"
              className={inputCls}
              value={f.next}
              onChange={(e) => setF({ ...f, next: e.target.value })}
            />
          </Field>
          <Field label="Nhập lại mật khẩu mới">
            <input
              type="password"
              autoComplete="new-password"
              className={inputCls}
              value={f.confirm}
              onChange={(e) => setF({ ...f, confirm: e.target.value })}
            />
          </Field>
          <Button type="submit" variant="primary" busy={busy} disabled={!f.current || f.next.length < 8}>
            Đổi mật khẩu
          </Button>
        </form>
        )}
      </section>

      <section className="space-y-4">
        <div className="rounded-2xl border border-line bg-white p-5">
          <h2 className="text-[17px] font-bold text-deep-2">Hệ thống</h2>
          <dl className="mt-3 space-y-4 text-sm">
            <div>
              <dt className="flex items-center gap-2">
                Lưu trữ dữ liệu <Chip tone={storage.tone}>{storage.label}</Chip>
              </dt>
              <dd className="mt-1 text-muted">{storage.text}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-2">
                Trợ lý AI <Chip tone={me.flags.ai ? "leaf" : "amber"}>{me.flags.ai ? "Đã kết nối" : "Chưa kết nối"}</Chip>
              </dt>
              <dd className="mt-1 text-muted">
                {me.flags.ai ?? "Chưa có khoá Claude API. Vẫn hỏi được qua tài khoản Claude của bạn, ở trang Trợ lý AI."}
              </dd>
            </div>
          </dl>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5">
          <h2 className="text-[17px] font-bold text-deep-2">Sao lưu</h2>
          <p className="mt-1 text-sm text-muted">
            Tải toàn bộ công việc, dự án, khách hàng, tài liệu, trình duyệt, lịch và tin nhắn về máy dưới dạng file JSON.
          </p>
          <a
            href="/api/export"
            className="mt-3 btn btn-secondary h-11 px-4 text-sm"
          >
            <IconDownload size={16} /> Tải dữ liệu sao lưu
          </a>
        </div>
        <Button icon={<IconLogout size={16} />} onClick={logout} className="w-full lg:hidden">
          Đăng xuất
        </Button>
      </section>

      <ClaudeAccess demo={me.flags.demo} />
      {me.flags.demo && <TelegramDemo />}
    </div>
  );
}
