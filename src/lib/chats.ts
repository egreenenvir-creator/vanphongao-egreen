import "server-only";
import { isDemo } from "./demo-mode";
import { kv } from "./store";
import type { AiChat, AiMessage, UserId } from "./types";

/*
  Cuộc trò chuyện với trợ lý AI, tách riêng theo từng người.
  - vpa:chats:<người>        danh sách (tên, thời gian)
  - vpa:ai:<người>:<cuộc>    tin nhắn của một cuộc
  - vpa:ai:<người>           lịch sử một luồng của bản cũ, được đưa thành một cuộc trò chuyện
*/
const KEEP = 200;
const OLD_ID = "ban-cu";

const listKey = (u: UserId) => `vpa:chats:${u}`;
const chatKey = (u: UserId, id: string) => `vpa:ai:${u}:${id}`;
const oldKey = (u: UserId) => `vpa:ai:${u}`;

function parse<T>(v: string | null | undefined): T | null {
  if (!v) return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}

export function validChatId(v: unknown): v is string {
  return typeof v === "string" && /^[a-z0-9-]{4,40}$/.test(v);
}

/** Tên cuộc trò chuyện lấy từ câu hỏi đầu, cắt ở ranh giới từ */
export function titleFrom(question: string): string {
  const t = question.replace(/\s+/g, " ").trim();
  if (t.length <= 60) return t;
  const cut = t.slice(0, 60);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 30))}…`;
}

export async function listChats(user: UserId): Promise<AiChat[]> {
  const old = parse<AiMessage[]>(await kv().get(oldKey(user)));
  if (old?.length) {
    await saveMessages(user, OLD_ID, old);
    await saveChat(user, {
      id: OLD_ID,
      title: titleFrom(old.find((m) => m.role === "user")?.content ?? "Trò chuyện trước đây"),
      createdAt: old[0].at,
      updatedAt: old[old.length - 1].at,
    });
    await kv().del(oldKey(user));
  }
  return Object.values(await kv().hgetall(listKey(user)))
    .map((v) => parse<AiChat>(v))
    .filter((c): c is AiChat => c !== null)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getChat(user: UserId, id: string): Promise<AiChat | null> {
  return parse<AiChat>(await kv().hget(listKey(user), id));
}

export async function saveChat(user: UserId, chat: AiChat): Promise<void> {
  await kv().hset(listKey(user), chat.id, JSON.stringify(chat));
}

export async function getMessages(user: UserId, id: string): Promise<AiMessage[]> {
  return parse<AiMessage[]>(await kv().get(chatKey(user, id))) ?? [];
}

export async function saveMessages(user: UserId, id: string, list: AiMessage[]): Promise<void> {
  await kv().set(chatKey(user, id), JSON.stringify(list.slice(-KEEP)));
}

export async function deleteChat(user: UserId, id: string): Promise<void> {
  await kv().hdel(listKey(user), id);
  await kv().del(chatKey(user, id));
}

/**
 * Ghi câu hỏi vào cuộc trò chuyện (tạo mới nếu chưa có) và trả về các tin nhắn tính tới câu đó.
 * from: vị trí tin nhắn được hỏi lại hoặc sửa; mọi tin từ vị trí đó trở đi được thay thế.
 */
export async function addQuestion(user: UserId, id: string, question: string, from?: number): Promise<AiMessage[]> {
  const at = new Date().toISOString();
  const [chat, before] = await Promise.all([getChat(user, id), getMessages(user, id)]);
  const kept = from === undefined ? before : before.slice(0, from);
  const list: AiMessage[] = [...kept, { role: "user", content: question, at }];
  await saveMessages(user, id, list);
  await saveChat(user, chat ? { ...chat, updatedAt: at } : { id, title: titleFrom(question), createdAt: at, updatedAt: at });
  return list.slice(-KEEP);
}

/** Ghi câu trả lời cho câu hỏi askedAt. Bỏ qua nếu cuộc đã xoá hoặc đã có câu hỏi khác thay thế. */
export async function addAnswer(user: UserId, id: string, answer: AiMessage, askedAt?: string): Promise<boolean> {
  const [chat, list] = await Promise.all([getChat(user, id), getMessages(user, id)]);
  const last = list[list.length - 1];
  if (!chat || last?.role !== "user" || (askedAt && last.at !== askedAt)) return false;
  await saveMessages(user, id, [...list, answer]);
  await saveChat(user, { ...chat, updatedAt: answer.at });
  return true;
}

/* ---------------- Dữ liệu mẫu cho bản demo ---------------- */

const SAMPLES: { id: string; title: string; hoursAgo: number; q: string; a: string }[] = [
  {
    id: "mau-email",
    title: "Mẫu: Email nhắc thanh toán đợt 2",
    hoursAgo: 3,
    q: "Soạn email lịch sự nhắc khách thanh toán đợt 2 hợp đồng xử lý nước thải. Để trống tên khách, số hợp đồng, số tiền.",
    a: "**Tiêu đề:** Đề nghị thanh toán đợt 2 theo hợp đồng số …\n\nKính gửi Quý Công ty …,\n\nCông ty Egreen cảm ơn Quý Công ty đã hợp tác. Theo hợp đồng số …, đợt thanh toán 2 với số tiền … đồng đã đến hạn ngày ….\n\nKính đề nghị Quý Công ty sắp xếp thanh toán trước ngày …. Nếu đã chuyển khoản, xin vui lòng bỏ qua thư này.\n\nTrân trọng,\nCông ty Egreen",
  },
  {
    id: "mau-giao-ban",
    title: "Mẫu: Chương trình họp giao ban",
    hoursAgo: 50,
    q: "Lập chương trình họp giao ban tuần trong 45 phút.",
    a: "| Thời gian | Nội dung | Chủ trì |\n| --- | --- | --- |\n| 10 phút | Việc quá hạn và hướng xử lý | Phó Giám đốc |\n| 15 phút | Tiến độ các dự án đang chạy | Phó Giám đốc |\n| 10 phút | Báo giá, hợp đồng, công nợ | Giám đốc |\n| 10 phút | Giao việc tuần tới | Giám đốc |\n\nNên gửi danh sách việc quá hạn trước buổi họp để vào thẳng phần xử lý.",
  },
];

export async function resetDemoChats(user: UserId): Promise<void> {
  if (!isDemo()) throw new Error("Chỉ đặt lại dữ liệu trên bản demo.");
  const ids = Object.keys(await kv().hgetall(listKey(user)));
  await Promise.all([...ids.map((id) => kv().del(chatKey(user, id))), kv().del(oldKey(user)), kv().del(listKey(user))]);
  for (const s of SAMPLES) {
    const at = new Date(Date.now() - s.hoursAgo * 3600_000).toISOString();
    await saveMessages(user, s.id, [
      { role: "user", content: s.q, at },
      { role: "assistant", content: s.a, at },
    ]);
    await saveChat(user, { id: s.id, title: s.title, createdAt: at, updatedAt: at });
  }
}
