import { Suspense } from "react";
import type { Metadata } from "next";
import { Splash } from "@/components/AppShell";
import { connection } from "next/server";
import { isDemo } from "@/lib/demo-mode";
import LoginView from "@/components/views/Login";

export const metadata: Metadata = { title: "Đăng nhập – Văn phòng số Egreen" };

async function Login() {
  await connection();
  return <LoginView demo={isDemo()} />;
}

export default function LoginPage() {
  return (
    <Suspense fallback={<Splash />}>
      <Login />
    </Suspense>
  );
}
