import type { NextRequest } from "next/server";
import { fail, ok, oneOf, optText, readBody, text, withUser } from "@/lib/api";
import { getOne, logActivity, nowTs, removeOne, saveOne } from "@/lib/db";
import { fmtDate, isISODate } from "@/lib/time";
import { EVENT_TYPES, type CalEvent } from "@/lib/types";
import { parseParticipants, validTimes } from "@/lib/validate";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/events/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const ev = await getOne<CalEvent>("events", id);
    if (!ev) return fail("Không tìm thấy lịch này.", 404);
    const b = await readBody(req);
    if ("title" in b) {
      const t = text(b.title, 200);
      if (!t) return fail("Tiêu đề không được để trống.");
      ev.title = t;
    }
    if (oneOf(b.type, EVENT_TYPES)) ev.type = b.type;
    if ("date" in b) {
      if (!isISODate(b.date)) return fail("Ngày không hợp lệ.");
      ev.date = b.date;
    }
    if ("start" in b || "end" in b) {
      const times = validTimes(b.start, b.end);
      if (times.error) return fail(times.error);
      ev.start = times.start;
      ev.end = times.end;
    }
    if ("location" in b) ev.location = optText(b.location, 200);
    if ("note" in b) ev.note = optText(b.note, 2000);
    if ("participants" in b) ev.participants = parseParticipants(b.participants, user.id);
    ev.updatedAt = nowTs();
    await saveOne("events", ev);
    await logActivity(user.id, `${user.title} sửa lịch "${ev.title}" ngày ${fmtDate(ev.date)}`, `/lich?ngay=${ev.date}`);
    return ok(ev);
  });
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/events/[id]">) {
  return withUser(req, async (user) => {
    const { id } = await ctx.params;
    const ev = await getOne<CalEvent>("events", id);
    if (!ev) return fail("Không tìm thấy lịch này.", 404);
    await removeOne("events", id);
    await logActivity(user.id, `${user.title} huỷ lịch "${ev.title}" ngày ${fmtDate(ev.date)}`, "/lich");
    return ok({ ok: true });
  });
}
