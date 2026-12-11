import type { NextRequest } from "next/server";
import { fail, ok, oneOf, optText, readBody, text, withUser } from "@/lib/api";
import { listAll, logActivity, newId, nowTs, saveOne } from "@/lib/db";
import { fmtDate, isISODate } from "@/lib/time";
import { EVENT_TYPES, type CalEvent } from "@/lib/types";
import { parseParticipants, validTimes } from "@/lib/validate";

export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    const list = await listAll<CalEvent>("events");
    list.sort((a, b) => (a.date + (a.start ?? "")).localeCompare(b.date + (b.start ?? "")));
    return ok(list);
  });
}

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const b = await readBody(req);
    const title = text(b.title, 200);
    if (!title) return fail("Nhập tiêu đề lịch.");
    if (!isISODate(b.date)) return fail("Chọn ngày.");
    const times = validTimes(b.start, b.end);
    if (times.error) return fail(times.error);
    const now = nowTs();
    const ev: CalEvent = {
      id: newId(),
      title,
      type: oneOf(b.type, EVENT_TYPES) ? b.type : "hop",
      date: b.date,
      start: times.start,
      end: times.end,
      location: optText(b.location, 200),
      participants: parseParticipants(b.participants, user.id),
      note: optText(b.note, 2000),
      createdBy: user.id,
      createdAt: now,
      updatedAt: now,
    };
    await saveOne("events", ev);
    await logActivity(
      user.id,
      `${user.title} thêm lịch "${title}" ngày ${fmtDate(ev.date)}`,
      `/lich?ngay=${ev.date}`,
    );
    return ok(ev, 201);
  });
}
