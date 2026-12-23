/**
 * Bản demo: dữ liệu mẫu, vào không cần mật khẩu, trợ lý trả lời mẫu.
 * Chỉ bật trên nhánh "demo" hoặc khi đặt DEMO=1, và không bao giờ bật trên bản chính.
 */
export function isDemo(): boolean {
  if (process.env.VERCEL_ENV === "production") return false;
  return process.env.DEMO === "1" || process.env.VERCEL_GIT_COMMIT_REF === "demo";
}
