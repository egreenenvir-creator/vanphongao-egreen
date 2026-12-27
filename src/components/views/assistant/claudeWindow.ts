import type { MouseEvent } from "react";

/**
 * Trang trò chuyện Egreen trên claude.ai: Claude trả lời bằng tài khoản của người đang mở.
 * claude.ai không cho trang khác nhúng vào khung, nên app mở nó thành cửa sổ nhỏ nằm cạnh.
 */
export const EGREEN_PAGE = "https://claude.ai/artifact/Pjg17Va1aDHEoufJfNWdJq";

let win: Window | null = null;

/**
 * Dùng cho onClick của một liên kết tới EGREEN_PAGE. Máy tính: mở cửa sổ nhỏ sát mép phải, đang mở sẵn thì đưa lên trước.
 * Điện thoại, hoặc trình duyệt chặn cửa sổ: để liên kết mở thẻ mới như thường.
 */
export function openBeside(e: MouseEvent) {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (!window.matchMedia("(hover: hover) and (min-width: 900px)").matches) return;
  if (win && !win.closed) {
    e.preventDefault();
    win.focus();
    return;
  }
  const { availWidth, availHeight } = window.screen;
  const left = (window.screen as Screen & { availLeft?: number }).availLeft ?? 0;
  const width = Math.min(520, Math.round(availWidth * 0.4));
  win = window.open("", "", `popup,width=${width},height=${availHeight},left=${left + availWidth - width},top=0`);
  if (!win) return;
  e.preventDefault();
  win.opener = null;
  win.location.href = EGREEN_PAGE;
}
