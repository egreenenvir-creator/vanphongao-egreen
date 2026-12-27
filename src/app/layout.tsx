import type { Metadata, Viewport } from "next";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Văn phòng số Egreen",
  description: "Nơi làm việc chung của Ban giám đốc Egreen: giao việc, trình duyệt, lịch và trợ lý AI.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0a7040",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
