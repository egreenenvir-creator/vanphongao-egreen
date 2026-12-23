import type { NextRequest } from "next/server";
import { withUser } from "@/lib/api";
import { listAll } from "@/lib/db";
import { todayISO } from "@/lib/time";

/** Tải toàn bộ dữ liệu văn phòng (không gồm mật khẩu) để sao lưu */
export async function GET(req: NextRequest) {
  return withUser(req, async (user) => {
    const [tasks, approvals, events, messages, posts, activity, projects, clients, deals, documents] = await Promise.all([
      listAll("tasks"),
      listAll("approvals"),
      listAll("events"),
      listAll("messages"),
      listAll("posts"),
      listAll("activity"),
      listAll("projects"),
      listAll("clients"),
      listAll("deals"),
      listAll("documents"),
    ]);
    const data = {
      exportedAt: new Date().toISOString(),
      exportedBy: user.id,
      tasks,
      approvals,
      events,
      messages,
      posts,
      activity,
      projects,
      clients,
      deals,
      documents,
    };
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="vanphongao-egreen-${todayISO()}.json"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
