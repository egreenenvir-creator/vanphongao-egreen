import "server-only";
import { randomUUID } from "crypto";
import { kv } from "./store";
import type { Activity, ReadState, UserId } from "./types";

export type Collection = "tasks" | "approvals" | "events" | "messages" | "posts" | "activity" | "projects" | "clients" | "deals" | "documents" | "calcs";

const key = (s: string) => `vpa:${s}`;

export function newId(): string {
  return randomUUID();
}

export function nowTs(): string {
  return new Date().toISOString();
}

export async function listAll<T>(col: Collection): Promise<T[]> {
  const h = await kv().hgetall(key(col));
  const out: T[] = [];
  for (const v of Object.values(h)) {
    try {
      out.push(JSON.parse(v) as T);
    } catch {
      /* bỏ qua bản ghi hỏng */
    }
  }
  return out;
}

export async function getOne<T>(col: Collection, id: string): Promise<T | null> {
  const v = await kv().hget(key(col), id);
  if (!v) return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}

export async function saveOne<T extends { id: string }>(col: Collection, item: T): Promise<T> {
  await kv().hset(key(col), item.id, JSON.stringify(item));
  return item;
}

export async function removeOne(col: Collection, id: string): Promise<void> {
  await kv().hdel(key(col), id);
}

export async function getDoc<T>(name: string): Promise<T | null> {
  const v = await kv().get(key(name));
  if (!v) return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}

export async function setDoc<T>(name: string, value: T): Promise<void> {
  await kv().set(key(name), JSON.stringify(value));
}

/** Mã hồ sơ trình duyệt theo năm: TK-2026-001 */
export async function nextApprovalCode(year: string): Promise<string> {
  const n = await kv().incr(key(`counter:approval:${year}`));
  return `TK-${year}-${String(n).padStart(3, "0")}`;
}

/** Mã dự án theo năm: DA-2026-001 */
export async function nextProjectCode(year: string): Promise<string> {
  const n = await kv().incr(key(`counter:project:${year}`));
  return `DA-${year}-${String(n).padStart(3, "0")}`;
}

/** Mã khách hàng: KH-001 */
export async function nextClientCode(): Promise<string> {
  const n = await kv().incr(key("counter:client"));
  return `KH-${String(n).padStart(3, "0")}`;
}

/** Mã báo giá, hợp đồng theo năm: HD-2026-001 */
export async function nextDealCode(year: string): Promise<string> {
  const n = await kv().incr(key(`counter:deal:${year}`));
  return `HD-${year}-${String(n).padStart(3, "0")}`;
}

const ACTIVITY_LIMIT = 300;

export async function logActivity(actorId: UserId, text: string, link: string): Promise<void> {
  const item: Activity = { id: newId(), actorId, text, link, createdAt: nowTs() };
  await saveOne("activity", item);
  // Dọn bớt nhật ký cũ thỉnh thoảng để dữ liệu không phình to
  if (Math.random() < 0.1) {
    const all = await listAll<Activity>("activity");
    if (all.length > ACTIVITY_LIMIT) {
      all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      for (const old of all.slice(0, all.length - ACTIVITY_LIMIT)) await removeOne("activity", old.id);
    }
  }
}

export async function getReadState(uid: UserId): Promise<ReadState> {
  const v = await kv().hget(key("read"), uid);
  return v ? (JSON.parse(v) as ReadState) : {};
}

export async function setReadState(uid: UserId, patch: Partial<ReadState>): Promise<void> {
  const cur = await getReadState(uid);
  await kv().hset(key("read"), uid, JSON.stringify({ ...cur, ...patch }));
}

/** Tạo bản tin chào mừng ở lần chạy đầu tiên */
export async function ensureSeed(): Promise<void> {
  const seeded = await kv().get(key("seeded"));
  if (seeded) return;
  await kv().set(key("seeded"), nowTs());
  await saveOne("posts", {
    id: newId(),
    authorId: "giamdoc",
    title: "Chào mừng đến Văn phòng số Egreen",
    content:
      "Đây là nơi Ban giám đốc giao việc, trình duyệt, xếp lịch và trao đổi với nhau.\n\n" +
      "- Giao việc: mục Giao việc\n- Trình báo giá, hợp đồng, đề nghị thanh toán: mục Trình duyệt\n" +
      "- Lịch họp, khảo sát, hạn nộp hồ sơ: mục Lịch\n- Soạn thảo, tóm tắt, nhắc việc: Trợ lý AI",
    pinned: true,
    createdAt: nowTs(),
    updatedAt: nowTs(),
  });
}
