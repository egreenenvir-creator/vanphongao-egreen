import type { NextRequest } from "next/server";
import { fail, ok, oneOf, optText, readBody, safeLink, text, withUser } from "@/lib/api";
import { getOne, listAll, logActivity, newId, nextApprovalCode, nowTs, saveOne } from "@/lib/db";
import { isISODate, todayISO } from "@/lib/time";
import { APPROVAL_TYPES, PEOPLE, isUserId, otherOf, type Approval, type Deal } from "@/lib/types";
import { parseAmount } from "@/lib/validate";

export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    const list = await listAll<Approval>("approvals");
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return ok(list);
  });
}

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const b = await readBody(req);
    const title = text(b.title, 200);
    if (!title) return fail("Nhập tiêu đề hồ sơ trình duyệt.");
    if (!oneOf(b.type, APPROVAL_TYPES)) return fail("Chọn loại hồ sơ.");
    const approverId = isUserId(b.approverId) && b.approverId !== user.id ? b.approverId : otherOf(user.id);
    if ("link" in b && text(b.link) && !safeLink(b.link)) {
      return fail("Đường dẫn tài liệu phải bắt đầu bằng https://");
    }
    const now = nowTs();
    const item: Approval = {
      id: newId(),
      code: await nextApprovalCode(todayISO().slice(0, 4)),
      type: b.type,
      title,
      description: text(b.description, 5000),
      amount: parseAmount(b.amount),
      partner: optText(b.partner, 200),
      link: safeLink(b.link),
      submitterId: user.id,
      approverId,
      status: "pending",
      dueDate: isISODate(b.dueDate) ? b.dueDate : undefined,
      createdAt: now,
      updatedAt: now,
      history: [{ at: now, by: user.id, action: "submit" }],
    };
    await saveOne("approvals", item);
    // Trình từ mục Khách hàng & hợp đồng: ghi lại để theo dõi kết quả duyệt ngay tại báo giá
    const deal = typeof b.dealId === "string" ? await getOne<Deal>("deals", b.dealId) : null;
    if (deal) await saveOne("deals", { ...deal, approvalId: item.id, updatedAt: now });
    await logActivity(
      user.id,
      `${user.title} trình ${PEOPLE[approverId].title} duyệt ${APPROVAL_TYPES[item.type].toLowerCase()} "${title}"`,
      `/trinh-ky?mo=${item.id}`,
    );
    return ok(item, 201);
  });
}
