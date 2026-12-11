"use client";

import { useSyncExternalStore } from "react";
import { mutate } from "swr";

/* ---------------- Gọi API ---------------- */

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api<T = unknown>(
  url: string,
  opts: { method?: string; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(url, {
    method: opts.method ?? "GET",
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  if (res.status === 401 && !url.startsWith("/api/auth/")) {
    // Tải lại hẳn trang đăng nhập để xoá mọi dữ liệu đang giữ trong bộ nhớ
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login";
    throw new ApiError("Phiên đăng nhập đã hết.", 401);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? "Có lỗi xảy ra, thử lại sau.", res.status);
  return data as T;
}

export const fetcher = <T,>(url: string) => api<T>(url);

/** Làm mới dữ liệu sau khi thay đổi */
export function refresh(...keys: string[]) {
  for (const k of [...keys, "/api/summary"]) void mutate(k);
}

/* ---------------- Thông báo nhỏ (toast) ---------------- */

export interface Toast {
  id: number;
  text: string;
  tone: "ok" | "error";
}

let toasts: Toast[] = [];
const listeners = new Set<() => void>();
let seq = 1;

function emit() {
  for (const l of listeners) l();
}

export function toast(text: string, tone: Toast["tone"] = "ok") {
  const t = { id: seq++, text, tone };
  toasts = [...toasts, t];
  emit();
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    emit();
  }, tone === "error" ? 5000 : 2800);
}

export function toastError(e: unknown) {
  toast(e instanceof Error ? e.message : "Có lỗi xảy ra, thử lại sau.", "error");
}

export function useToasts(): Toast[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => toasts,
    () => toasts,
  );
}
