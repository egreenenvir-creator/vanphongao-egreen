"use client";

import { useSyncExternalStore } from "react";
import useSWR from "swr";
import { api, fetcher, toast, toastError } from "../client";
import { IconCopy } from "../icons";
import { Button } from "../ui";
import type { ClaudeConnection } from "@/lib/types";

const none = () => () => {};
const when = (iso: string) => new Date(iso).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });

/** Nối tài khoản Claude để Trợ lý Egreen tự đọc dữ liệu, không phải chép dán */
export default function ClaudeAccess({ demo }: { demo: boolean }) {
  const { data, mutate } = useSWR<ClaudeConnection[]>("/api/oauth/connections", fetcher);
  const url = useSyncExternalStore(none, () => `${window.location.origin}/mcp`, () => "");

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast("Đã chép địa chỉ kết nối");
    } catch {
      toast("Trình duyệt không cho chép. Bôi đen địa chỉ rồi chép tay.", "error");
    }
  }

  async function off(id: string) {
    try {
      await mutate(await api<ClaudeConnection[]>("/api/oauth/connections", { method: "DELETE", body: { id } }), { revalidate: false });
      toast("Đã ngắt kết nối. Claude không đọc được dữ liệu nữa.");
    } catch (e) {
      toastError(e);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-white p-5 lg:col-span-2">
      <h2 className="text-[17px] font-bold text-deep-2">Kết nối với Claude</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        Nối một lần, sau đó Trợ lý Egreen tự đọc dữ liệu mới nhất trong Văn phòng số để trả lời. Claude chỉ đọc, không sửa được gì.
      </p>
      {demo && (
        <p className="mt-3 max-w-2xl rounded-lg bg-water-2 px-4 py-2.5 text-sm text-ink-2">
          Bản demo đang khoá bằng tài khoản Vercel nên Claude chưa vào được. Kết nối dùng được trên app chính.
        </p>
      )}
      <div className="mt-4 grid gap-x-10 gap-y-6 lg:grid-cols-2">
        <ol className="list-decimal space-y-3 pl-5 text-[15px] leading-relaxed marker:font-semibold marker:text-deep">
          <li>
            Chép địa chỉ này:
            <span className="mt-1.5 flex items-center gap-2">
              <code className="min-w-0 flex-1 rounded-lg bg-water-2 px-3 py-2.5 text-sm break-all">{url}</code>
              <Button onClick={copy} icon={<IconCopy size={16} />} className="min-h-11 shrink-0">
                Chép
              </Button>
            </span>
          </li>
          <li>
            Mở{" "}
            <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener noreferrer" className="font-medium text-deep underline">
              trang Connectors của Claude
            </a>
            , bấm <strong className="font-semibold">Add custom connector</strong>.
          </li>
          <li>
            Dán địa chỉ, đặt tên đúng là <strong className="font-semibold">Egreen</strong>, bấm <strong className="font-semibold">Add</strong> rồi{" "}
            <strong className="font-semibold">Connect</strong>.
          </li>
          <li>
            Đăng nhập Văn phòng số nếu được hỏi, rồi bấm <strong className="font-semibold">Cho phép đọc</strong>.
          </li>
        </ol>
        <div>
          <h3 className="text-[15px] font-semibold">Đang kết nối</h3>
          {data?.length ? (
            <ul className="mt-2 divide-y divide-line-2">
              {data.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-medium">Tài khoản Claude</span>
                    <span className="text-muted">Nối lúc {when(c.createdAt)}</span>
                  </span>
                  <Button onClick={() => void off(c.id)} className="min-h-11 shrink-0">
                    Ngắt kết nối
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">{data ? "Chưa có tài khoản Claude nào được nối." : "Đang tải…"}</p>
          )}
        </div>
      </div>
    </section>
  );
}
