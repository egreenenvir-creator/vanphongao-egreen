import type { NextRequest } from "next/server";
import { fail, ok, oneOf, optText, readBody, safeLink, text, withUser } from "@/lib/api";
import { getOne, logActivity, nowTs, removeOne, saveOne } from "@/lib/db";
import { isISODate } from "@/lib/time";
import { APPROVAL_TYPES, type Approval } from "@/lib/types";
import { parseAmount } from "@/lib/validate";

/**
 * Hành động trên hồ sơ trình duyệt:
 * - Người duyệt: approve | reject | revise (từ chối và yêu cầu bổ sung cần ghi lý do)
 * - Người trình: resubmit (kèm chỉnh sửa) khi hồ sơ ở trạng thái "Cần bổ sung"
 * - Cả hai: comment
 */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/approvals/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const item = await getOne<Approval>("approvals", id);
    if (!item) return fail("Không tìm thấy hồ sơ này.", 404);
    const b = await readBody(req);
    const action = b.action;
    const note = text(b.note, 2000);
    const now = nowTs();
    const link = `/trinh-ky?mo=${item.id}`;

    if (action === "approve" || action === "reject" || action === "revise") {
      if (item.approverId !== user.id) return fail("Chỉ người được trình mới duyệt được hồ sơ này.", 403);
      if (item.status !== "pending") return fail("Hồ sơ không còn ở trạng thái chờ duyệt.", 409);
      if (action !== "approve" && !note) {
        return fail(action === "reject" ? "Ghi lý do từ chối." : "Ghi nội dung cần bổ sung.");
      }
      item.status = action === "approve" ? "approved" : action === "reject" ? "rejected" : "revise";
      item.decisionNote = note || undefined;
      item.decidedAt = now;
      item.history.push({ at: now, by: user.id, action, note: note || undefined });
      const verb =
        action === "approve" ? "đã duyệt" : action === "reject" ? "từ chối" : "yêu cầu bổ sung";
      await saveOne("approvals", { ...item, updatedAt: now });
      await logActivity(user.id, `${user.title} ${verb} ${item.code} "${item.title}"`, link);
      return ok({ ...item, updatedAt: now });
    }

    if (action === "resubmit") {
      if (item.submitterId !== user.id) return fail("Chỉ người trình mới trình lại được.", 403);
      if (item.status !== "revise") return fail("Chỉ trình lại hồ sơ đang ở trạng thái cần bổ sung.", 409);
      const f = (b.fields ?? {}) as Record<string, unknown>;
      if ("title" in f && text(f.title, 200)) item.title = text(f.title, 200);
      if ("description" in f) item.description = text(f.description, 5000);
      if (oneOf(f.type, APPROVAL_TYPES)) item.type = f.type;
      if ("amount" in f) item.amount = parseAmount(f.amount);
      if ("partner" in f) item.partner = optText(f.partner, 200);
      if ("link" in f) item.link = safeLink(f.link);
      if ("dueDate" in f) item.dueDate = isISODate(f.dueDate) ? f.dueDate : undefined;
      item.status = "pending";
      item.decisionNote = undefined;
      item.decidedAt = undefined;
      item.history.push({ at: now, by: user.id, action: "resubmit", note: note || undefined });
      item.updatedAt = now;
      await saveOne("approvals", item);
      await logActivity(user.id, `${user.title} trình lại ${item.code} "${item.title}"`, link);
      return ok(item);
    }

    if (action === "comment") {
      if (!note) return fail("Nhập nội dung ghi chú.");
      item.history.push({ at: now, by: user.id, action: "comment", note });
      item.updatedAt = now;
      await saveOne("approvals", item);
      await logActivity(user.id, `${user.title} ghi chú vào ${item.code}`, link);
      return ok(item);
    }

    return fail("Thao tác không hợp lệ.");
  });
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/approvals/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const item = await getOne<Approval>("approvals", id);
    if (!item) return fail("Không tìm thấy hồ sơ này.", 404);
    if (item.submitterId !== user.id) return fail("Chỉ người trình mới rút được hồ sơ.", 403);
    if (item.status === "approved" || item.status === "rejected") {
      return fail("Hồ sơ đã có kết quả nên không rút được.", 409);
    }
    await removeOne("approvals", id);
    await logActivity(user.id, `${user.title} rút hồ sơ ${item.code} "${item.title}"`, "/trinh-ky");
    return ok({ ok: true });
  });
}
