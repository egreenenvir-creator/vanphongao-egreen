import { Suspense } from "react";
import type { Metadata } from "next";
import { Splash } from "@/components/AppShell";
import LoginView from "@/components/views/Login";

export const metadata: Metadata = { title: "Đăng nhập – Văn phòng ảo Egreen" };

export default function LoginPage() {
  return (
    <Suspense fallback={<Splash />}>
      <LoginView />
    </Suspense>
  );
}
