import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { getAuthRecord, secret, sign } from "./auth";
import { kv } from "./store";
import { isUserId, type ClaudeConnection, type UserId } from "./types";

/**
 * Cho tài khoản Claude của người dùng đọc dữ liệu văn phòng (OAuth 2.1 kèm PKCE).
 * Mỗi lần bấm "Cho phép" tạo một kết nối lưu trong kho; ngắt kết nối thì mọi khoá đã cấp hết hiệu lực ngay.
 */

/** Chỉ trả mã về claude.ai, nên trang lạ không thể xin quyền */
const CALLBACKS = ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"];
export const CLIENT_ID = "claude";
export const SCOPE = "doc";

const CODE_SECONDS = 120;
export const ACCESS_SECONDS = 3600;
const IDLE_DAYS = 90;
/** Claude có thể gửi lại yêu cầu vì mạng chập chờn, nên khoá làm mới vừa thay vẫn dùng được trong chốc lát */
const GRACE_MS = 60_000;

const KEY = "vpa:claude-connections";

interface Grant extends ClaudeConnection {
  uid: UserId;
  /** Đã đổi mã lấy khoá chưa; mỗi mã chỉ đổi được một lần */
  redeemed: boolean;
  /** Khoá làm mới đang dùng và khoá ngay trước đó */
  nonce: string;
  prev?: string;
  rotatedAt?: number;
}

type Claims = { t: "code" | "access" | "refresh"; g: string; aud: string; exp: number; pv: string; cc?: string; ru?: string; n?: string };

export function isCallback(uri: unknown): uri is string {
  return typeof uri === "string" && CALLBACKS.includes(uri);
}

/** Địa chỉ gốc của app như người dùng thấy */
export function originOf(req: Request): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0] ?? new URL(req.url).protocol.replace(":", "");
  return `${proto}://${host}`;
}

export const resourceOf = (origin: string) => `${origin}/mcp`;

async function key() {
  // Khoá riêng, để mã cấp cho Claude không dùng làm phiên đăng nhập được
  return `claude:${await secret()}`;
}

async function pack(c: Claims): Promise<string> {
  const payload = Buffer.from(JSON.stringify(c)).toString("base64url");
  return `${payload}.${sign(payload, await key())}`;
}

async function unpack(token: unknown, t: Claims["t"]): Promise<Claims | null> {
  if (typeof token !== "string") return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(payload, await key()));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const c = JSON.parse(Buffer.from(payload, "base64url").toString()) as Claims;
  return c.t === t && c.exp > Date.now() ? c : null;
}

async function loadGrant(id: string): Promise<Grant | null> {
  const raw = await kv().hget(KEY, id);
  return raw ? (JSON.parse(raw) as Grant) : null;
}

const saveGrant = (g: Grant) => kv().hset(KEY, g.id, JSON.stringify(g));

/** Đổi mật khẩu thì các kết nối cũ hết hiệu lực, giống phiên đăng nhập */
const passwordMark = async (uid: UserId) => (await getAuthRecord(uid)).hash.slice(0, 12);

async function live(c: Claims | null): Promise<Grant | null> {
  if (!c) return null;
  const g = await loadGrant(c.g);
  return g && isUserId(g.uid) && (await passwordMark(g.uid)) === c.pv ? g : null;
}

export async function createCode(uid: UserId, origin: string, redirectUri: string, challenge: string): Promise<string> {
  const now = new Date().toISOString();
  const g: Grant = { id: randomBytes(12).toString("hex"), uid, createdAt: now, usedAt: now, redeemed: false, nonce: "" };
  await saveGrant(g);
  return pack({
    t: "code",
    g: g.id,
    aud: resourceOf(origin),
    exp: Date.now() + CODE_SECONDS * 1000,
    pv: await passwordMark(uid),
    cc: challenge,
    ru: redirectUri,
  });
}

async function issue(g: Grant, aud: string, pv: string) {
  return {
    access_token: await pack({ t: "access", g: g.id, aud, pv, exp: Date.now() + ACCESS_SECONDS * 1000 }),
    token_type: "Bearer",
    expires_in: ACCESS_SECONDS,
    refresh_token: await pack({ t: "refresh", g: g.id, aud, pv, n: g.nonce, exp: Date.now() + IDLE_DAYS * 86400_000 }),
    scope: SCOPE,
  };
}

export async function redeemCode(code: unknown, verifier: unknown, redirectUri: unknown) {
  const c = await unpack(code, "code");
  const g = await live(c);
  if (!c || !g || typeof verifier !== "string" || redirectUri !== c.ru) return null;
  if (createHash("sha256").update(verifier).digest("base64url") !== c.cc) return null;
  if (g.redeemed) {
    // Mã bị dùng lần hai là dấu hiệu lộ mã: huỷ luôn kết nối
    await kv().hdel(KEY, g.id);
    return null;
  }
  const next: Grant = { ...g, redeemed: true, nonce: randomBytes(9).toString("hex") };
  await saveGrant(next);
  return issue(next, c.aud, c.pv);
}

export async function refresh(token: unknown) {
  const c = await unpack(token, "refresh");
  const g = await live(c);
  if (!c || !g) return null;
  if (c.n === g.nonce) {
    const next: Grant = { ...g, prev: g.nonce, rotatedAt: Date.now(), nonce: randomBytes(9).toString("hex"), usedAt: new Date().toISOString() };
    await saveGrant(next);
    return issue(next, c.aud, c.pv);
  }
  if (c.n === g.prev && Date.now() - (g.rotatedAt ?? 0) < GRACE_MS) return issue(g, c.aud, c.pv);
  return null;
}

/** Khoá đọc hợp lệ thuộc về ai */
export async function readAccess(token: string): Promise<{ uid: UserId; aud: string; exp: number; id: string } | null> {
  const c = await unpack(token, "access");
  const g = await live(c);
  return c && g?.redeemed ? { uid: g.uid, aud: c.aud, exp: c.exp, id: g.id } : null;
}

/** Kết nối đang dùng của một người; dọn luôn các lần bấm dở và kết nối bỏ lâu */
export async function listConnections(uid: UserId): Promise<ClaudeConnection[]> {
  const out: ClaudeConnection[] = [];
  for (const raw of Object.values(await kv().hgetall(KEY))) {
    const g = JSON.parse(raw) as Grant;
    const age = Date.now() - Date.parse(g.usedAt);
    if (age > (g.redeemed ? IDLE_DAYS * 86400_000 : CODE_SECONDS * 1000)) await kv().hdel(KEY, g.id);
    else if (g.uid === uid && g.redeemed) out.push({ id: g.id, createdAt: g.createdAt, usedAt: g.usedAt });
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function disconnect(uid: UserId, id: string): Promise<void> {
  if ((await loadGrant(id))?.uid === uid) await kv().hdel(KEY, id);
}
