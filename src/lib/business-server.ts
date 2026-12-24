import "server-only";
import { oneOf, optText, safeLink, text } from "./api";
import { getOne, newId } from "./db";
import { isISODate } from "./time";
import { CALC_KINDS } from "./calc";
import {
  CLIENT_STATUS,
  DEAL_STAGE,
  DOC_TYPES,
  TASK_CATEGORIES,
  type Calc,
  type Client,
  type Contact,
  type Deal,
  type OfficeDoc,
  type Project,
} from "./types";
import { parseAmount } from "./validate";

/* Đọc dữ liệu gửi lên cho khách hàng, hợp đồng và tài liệu.
   Trả về chuỗi khi có lỗi cần báo cho người dùng. */

type Body = Record<string, unknown>;

const LINK_ERROR = "Đường dẫn phải bắt đầu bằng https://";
const date = (v: unknown) => (isISODate(v) ? v : undefined);

function parseContacts(v: unknown): Contact[] {
  if (!Array.isArray(v)) return [];
  const out: Contact[] = [];
  for (const r of v.slice(0, 20) as Body[]) {
    const name = text(r?.name, 100);
    if (!name) continue;
    out.push({
      id: optText(r.id, 60) ?? newId(),
      name,
      role: optText(r.role, 100),
      phone: optText(r.phone, 40),
      email: optText(r.email, 120),
    });
  }
  return out;
}

export function applyClient(c: Client, b: Body): string | null {
  if ("name" in b) c.name = text(b.name, 200);
  if (!c.name) return "Nhập tên khách hàng.";
  if ("taxCode" in b) c.taxCode = optText(b.taxCode, 20);
  if ("address" in b) c.address = optText(b.address, 300);
  if ("industry" in b) c.industry = optText(b.industry, 100);
  if ("note" in b) c.note = text(b.note, 5000);
  if ("contacts" in b) c.contacts = parseContacts(b.contacts);
  if (oneOf(b.status, CLIENT_STATUS)) c.status = b.status;
  return null;
}

export async function applyDeal(d: Deal, b: Body, today: string): Promise<string | null> {
  if ("title" in b) d.title = text(b.title, 200);
  if (!d.title) return "Nhập tên báo giá hoặc hợp đồng.";
  if ("clientId" in b) {
    const client = await getOne<Client>("clients", text(b.clientId, 100));
    if (!client) return "Chọn khách hàng.";
    d.clientId = client.id;
  }
  if (!d.clientId) return "Chọn khách hàng.";
  if (oneOf(b.category, TASK_CATEGORIES)) d.category = b.category;
  if ("value" in b) d.value = parseAmount(b.value);
  if ("quoteDate" in b) d.quoteDate = date(b.quoteDate);
  if ("signedAt" in b) d.signedAt = date(b.signedAt);
  if ("endDate" in b) d.endDate = date(b.endDate);
  if ("note" in b) d.note = text(b.note, 5000);
  if ("link" in b) {
    if (text(b.link) && !safeLink(b.link)) return LINK_ERROR;
    d.link = safeLink(b.link);
  }
  if (oneOf(b.stage, DEAL_STAGE)) {
    d.stage = b.stage;
    if (d.stage === "sent") d.quoteDate ??= today;
    if (d.stage === "signed") d.signedAt ??= today;
    else d.signedAt = undefined;
  }
  return null;
}

export async function applyDocument(d: OfficeDoc, b: Body): Promise<string | null> {
  if ("title" in b) d.title = text(b.title, 300);
  if (!d.title) return "Nhập tên hoặc trích yếu văn bản.";
  if (oneOf(b.type, DOC_TYPES)) d.type = b.type;
  if ("number" in b) d.number = optText(b.number, 100);
  if ("party" in b) d.party = optText(b.party, 200);
  if ("date" in b) d.date = date(b.date);
  if ("expiresAt" in b) d.expiresAt = date(b.expiresAt);
  if (d.date && d.expiresAt && d.expiresAt < d.date) return "Ngày hết hạn phải sau ngày văn bản.";
  if ("note" in b) d.note = text(b.note, 5000);
  if ("clientId" in b) d.clientId = (await getOne<Client>("clients", text(b.clientId, 100)))?.id;
  if ("projectId" in b) d.projectId = (await getOne<Project>("projects", text(b.projectId, 100)))?.id;
  if ("link" in b) {
    if (text(b.link) && !safeLink(b.link)) return LINK_ERROR;
    d.link = safeLink(b.link);
  }
  return null;
}

/** Chỉ nhận các ô dạng chữ, giới hạn số ô và độ dài để dữ liệu không phình to */
export async function applyCalc(c: Calc, b: Body): Promise<string | null> {
  if ("name" in b) c.name = text(b.name, 200);
  if (!c.name) return "Đặt tên cho bản tính.";
  if (oneOf(b.kind, CALC_KINDS)) c.kind = b.kind;
  if ("projectId" in b) c.projectId = (await getOne<Project>("projects", text(b.projectId, 100)))?.id;
  if (b.data && typeof b.data === "object" && !Array.isArray(b.data)) {
    const out: Calc["data"] = {};
    const entries = Object.entries(b.data as Body).filter(([k, v]) => /^[A-Za-z0-9_]{1,24}$/.test(k) && typeof v === "string" && v);
    if (entries.length > 600) return "Bản tính có quá nhiều ô.";
    for (const [k, v] of entries) out[k] = (v as string).slice(0, 300);
    c.data = out;
  }
  return null;
}
