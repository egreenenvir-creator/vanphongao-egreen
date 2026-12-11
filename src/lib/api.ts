import "server-only";
import type { NextRequest } from "next/server";
import { currentUser } from "./auth";
import type { Person } from "./types";

export function ok(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(message: string, status = 400): Response {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function withUser(
  req: NextRequest,
  fn: (user: Person) => Promise<Response>,
): Promise<Response> {
  const user = await currentUser(req);
  if (!user) return fail("Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.", 401);
  try {
    return await fn(user);
  } catch (e) {
    console.error(e);
    return fail("Máy chủ gặp lỗi khi xử lý yêu cầu. Thử lại sau ít phút.", 500);
  }
}

export async function readBody<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const b = await req.json();
    return (b && typeof b === "object" ? b : {}) as T;
  } catch {
    return {} as T;
  }
}

/** Chuỗi đã cắt khoảng trắng và giới hạn độ dài; không phải chuỗi thì trả về "" */
export function text(v: unknown, max = 500): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export function optText(v: unknown, max = 500): string | undefined {
  const t = text(v, max);
  return t ? t : undefined;
}

export function oneOf<T extends string>(v: unknown, allowed: readonly T[] | Record<T, unknown>): v is T {
  const list = Array.isArray(allowed) ? allowed : Object.keys(allowed);
  return typeof v === "string" && (list as string[]).includes(v);
}

export function safeLink(v: unknown): string | undefined {
  const t = text(v, 1000);
  if (!t) return undefined;
  try {
    const u = new URL(t);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}
