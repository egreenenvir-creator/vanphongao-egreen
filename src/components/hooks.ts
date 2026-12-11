"use client";

import { useCallback, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Trạng thái giữ trên địa chỉ trang, ví dụ ?mo=<id> mở chi tiết, ?tao=1 mở form tạo mới.
 * Nhờ vậy liên kết từ trang Tổng quan hay chuông thông báo mở đúng mục cần xem.
 */
export function useUrlUpdate(): (patch: Record<string, string | null>) => void {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router],
  );
}

export function useUrlState(name: string): [string | null, (v: string | null) => void] {
  const params = useSearchParams();
  const update = useUrlUpdate();
  const value = params.get(name);
  const set = useCallback((v: string | null) => update({ [name]: v }), [name, update]);
  return [value, set];
}

/** Trạng thái nhớ trong trình duyệt (ví dụ kiểu xem bảng/danh sách) */
export function useLocalState<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      return (localStorage.getItem(key) as T) || initial;
    } catch {
      return initial;
    }
  });
  const set = useCallback(
    (nv: T) => {
      setV(nv);
      try {
        localStorage.setItem(key, nv);
      } catch {
        /* trình duyệt chặn lưu trữ */
      }
    },
    [key],
  );
  return [v, set];
}
