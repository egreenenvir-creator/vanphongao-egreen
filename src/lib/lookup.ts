import "server-only";
import { listAll, type Collection } from "./db";
import { plain } from "./plain";
import {
  APPROVAL_STATUS,
  APPROVAL_TYPES,
  CLIENT_STATUS,
  DEAL_STAGE,
  DOC_TYPES,
  EVENT_TYPES,
  PEOPLE,
  PROJECT_STATUS,
  TASK_STATUS,
  isUserId,
  type Client,
  type Project,
} from "./types";

type Row = Record<string, unknown>;

/** Các mục Claude được tra cứu. Tin nhắn riêng, trò chuyện với trợ lý và tài khoản không nằm trong đây. */
const KINDS: { col: Collection; name: string; labels: Record<string, Record<string, string>> }[] = [
  { col: "clients", name: "Khách hàng", labels: { status: CLIENT_STATUS } },
  { col: "projects", name: "Dự án", labels: { status: PROJECT_STATUS } },
  { col: "deals", name: "Báo giá, hợp đồng", labels: { stage: DEAL_STAGE } },
  { col: "tasks", name: "Công việc", labels: { status: TASK_STATUS } },
  { col: "approvals", name: "Trình duyệt", labels: { status: APPROVAL_STATUS, type: APPROVAL_TYPES } },
  { col: "documents", name: "Tài liệu, văn bản", labels: { type: DOC_TYPES } },
  { col: "events", name: "Lịch", labels: { type: EVENT_TYPES } },
  { col: "posts", name: "Bảng tin", labels: {} },
];

const MAX_ROWS = 15;
const MAX_CHARS = 24_000;

/** Tìm bản ghi chứa đủ các từ khoá, trả về đầy đủ chi tiết để Claude đọc */
export async function lookup(query: string): Promise<string> {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const all = await Promise.all(KINDS.map((k) => listAll<Row>(k.col)));
  const clients = new Map((all[0] as unknown as Client[]).map((c) => [c.id, c.name]));
  const projects = new Map((all[1] as unknown as Project[]).map((p) => [p.id, `${p.code} ${p.name}`]));

  /** Thay mã nội bộ bằng tên, bỏ phần trống */
  const clean = (v: unknown, k = ""): unknown => {
    if (Array.isArray(v)) return v.length ? v.map((x) => clean(x)) : undefined;
    if (v && typeof v === "object") {
      const out: Row = {};
      for (const [name, x] of Object.entries(v)) {
        const c = name === "id" ? undefined : clean(x, name);
        if (c !== undefined) out[name.replace(/Id$/, "")] = c;
      }
      return out;
    }
    if (v === "" || v === null) return undefined;
    if (isUserId(v)) return PEOPLE[v].title;
    if (k === "clientId") return clients.get(String(v));
    if (k === "projectId") return projects.get(String(v));
    return k.endsWith("Id") ? undefined : v;
  };

  const found = KINDS.flatMap((k, i) =>
    all[i].map((row) => {
      const r = clean(row) as Row;
      for (const [f, map] of Object.entries(k.labels)) r[f] = map[String(r[f])] ?? r[f];
      return { text: `${k.name}: ${JSON.stringify(r)}`, at: String(row.updatedAt ?? row.createdAt ?? "") };
    }),
  )
    .filter((x) => {
      const t = plain(x.text);
      return words.every((w) => t.includes(w));
    })
    .sort((a, b) => b.at.localeCompare(a.at));

  if (!found.length) return `Không có bản ghi nào chứa "${query}". Thử từ khoá ngắn hơn.`;
  const shown: string[] = [];
  let size = 0;
  for (const { text } of found.slice(0, MAX_ROWS)) {
    size += text.length;
    if (size > MAX_CHARS && shown.length) break;
    shown.push(text.slice(0, MAX_CHARS));
  }
  const rest = found.length - shown.length;
  return `Tìm thấy ${found.length} bản ghi${rest ? `, hiện ${shown.length} bản ghi mới nhất` : ""}:\n${shown.join("\n")}`;
}
