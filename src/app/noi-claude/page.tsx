import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Splash } from "@/components/AppShell";
import ConnectClaude from "@/components/views/ConnectClaude";
import LoginView from "@/components/views/Login";
import { SESSION_COOKIE, readSessionToken } from "@/lib/auth";
import { isCallback } from "@/lib/connect";
import { isDemo } from "@/lib/demo-mode";
import { PEOPLE } from "@/lib/types";

export const metadata: Metadata = { title: "Kết nối Claude – Văn phòng số Egreen" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function Connect({ searchParams }: Props) {
  const q = await searchParams;
  const one = (k: string) => (typeof q[k] === "string" ? q[k] : "");
  const uid = await readSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  const redirectUri = one("redirect_uri");
  const valid = isCallback(redirectUri) && one("response_type") === "code" && one("code_challenge_method") === "S256" && one("code_challenge");
  if (!valid) return <ConnectClaude />;
  if (!uid) return <LoginView demo={isDemo()} stay />;
  return (
    <ConnectClaude
      user={PEOPLE[uid]}
      request={{ redirectUri, challenge: one("code_challenge"), state: one("state") || undefined, resource: one("resource") || undefined }}
    />
  );
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<Splash />}>
      <Connect {...props} />
    </Suspense>
  );
}
