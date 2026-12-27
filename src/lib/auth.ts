import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import { isDemo } from "./demo-mode";
import { kv } from "./store";
import { PEOPLE, isUserId, type Person, type UserId } from "./types";

export const SESSION_COOKIE = "vpa_session";
const SESSION_DAYS = 30;

export const DEFAULT_PASSWORD = "Egreen@2026";

interface AuthRecord {
  id: UserId;
  salt: string;
  hash: string;
  changed: boolean;
  updatedAt: string;
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString("hex");
}

function initialPassword(uid: UserId): string {
  const env =
    uid === "giamdoc" ? process.env.INITIAL_PASSWORD_GIAMDOC : process.env.INITIAL_PASSWORD_PHOGIAMDOC;
  return env || process.env.INITIAL_PASSWORD || DEFAULT_PASSWORD;
}

export async function getAuthRecord(uid: UserId): Promise<AuthRecord> {
  const raw = await kv().hget("vpa:auth", uid);
  if (raw) return JSON.parse(raw) as AuthRecord;
  const salt = randomBytes(16).toString("hex");
  const rec: AuthRecord = {
    id: uid,
    salt,
    hash: hashPassword(initialPassword(uid), salt),
    changed: false,
    updatedAt: new Date().toISOString(),
  };
  await kv().hset("vpa:auth", uid, JSON.stringify(rec));
  return rec;
}

export async function verifyPassword(uid: UserId, password: string): Promise<boolean> {
  const rec = await getAuthRecord(uid);
  const a = Buffer.from(hashPassword(password, rec.salt), "hex");
  const b = Buffer.from(rec.hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function setPassword(uid: UserId, password: string): Promise<void> {
  const salt = randomBytes(16).toString("hex");
  const rec: AuthRecord = {
    id: uid,
    salt,
    hash: hashPassword(password, salt),
    changed: true,
    updatedAt: new Date().toISOString(),
  };
  await kv().hset("vpa:auth", uid, JSON.stringify(rec));
}

/* ---------- Giới hạn đăng nhập sai ---------- */

const MAX_FAILS = 8;
const LOCK_MINUTES = 15;

export async function loginLockedMinutes(uid: UserId): Promise<number> {
  const raw = await kv().hget("vpa:loginfail", uid);
  if (!raw) return 0;
  const { count, first } = JSON.parse(raw) as { count: number; first: number };
  const elapsed = (Date.now() - first) / 60000;
  if (elapsed > LOCK_MINUTES) return 0;
  return count >= MAX_FAILS ? Math.ceil(LOCK_MINUTES - elapsed) : 0;
}

export async function recordLoginFail(uid: UserId): Promise<void> {
  const raw = await kv().hget("vpa:loginfail", uid);
  let rec = raw ? (JSON.parse(raw) as { count: number; first: number }) : { count: 0, first: Date.now() };
  if ((Date.now() - rec.first) / 60000 > LOCK_MINUTES) rec = { count: 0, first: Date.now() };
  rec.count += 1;
  await kv().hset("vpa:loginfail", uid, JSON.stringify(rec));
}

export async function clearLoginFails(uid: UserId): Promise<void> {
  await kv().hdel("vpa:loginfail", uid);
}

/* ---------- Phiên đăng nhập (cookie ký HMAC) ---------- */

export async function secret(): Promise<string> {
  // Khoá riêng cho bản demo, để phiên demo không dùng được trên bản chính
  if (process.env.SESSION_SECRET) return (isDemo() ? "demo:" : "") + process.env.SESSION_SECRET;
  const store = kv();
  let s = await store.get("vpa:secret");
  if (!s) {
    s = randomBytes(32).toString("hex");
    await store.set("vpa:secret", s);
  }
  return s;
}

export function sign(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export async function createSessionToken(uid: UserId): Promise<string> {
  const rec = await getAuthRecord(uid);
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Date.now() + SESSION_DAYS * 86400000, pv: rec.hash.slice(0, 12) }),
  ).toString("base64url");
  return `${payload}.${sign(payload, await secret())}`;
}

export async function readSessionToken(token: string | undefined): Promise<UserId | null> {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload, await secret());
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
      uid: unknown;
      exp: number;
      pv: string;
    };
    if (!isUserId(data.uid) || data.exp < Date.now()) return null;
    // Đổi mật khẩu thì các phiên cũ hết hiệu lực
    const rec = await getAuthRecord(data.uid);
    if (rec.hash.slice(0, 12) !== data.pv) return null;
    return data.uid;
  } catch {
    return null;
  }
}

export async function currentUser(req: NextRequest): Promise<Person | null> {
  const uid = await readSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  return uid ? PEOPLE[uid] : null;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && !process.env.ALLOW_HTTP,
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  };
}
