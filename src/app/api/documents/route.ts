import type { NextRequest } from "next/server";
import { fail, ok, readBody, withUser } from "@/lib/api";
import { applyDocument } from "@/lib/business-server";
import { listAll, logActivity, newId, nowTs, saveOne } from "@/lib/db";
import { DOC_TYPES, type OfficeDoc } from "@/lib/types";

export async function GET(req: NextRequest) {
  return withUser(req, async () => {
    const list = await listAll<OfficeDoc>("documents");
    return ok(list.sort((a, b) => (b.date ?? b.createdAt).localeCompare(a.date ?? a.createdAt)));
  });
}

export async function POST(req: NextRequest) {
  return withUser(req, async (user) => {
    const now = nowTs();
    const doc: OfficeDoc = { id: newId(), type: "den", title: "", note: "", creatorId: user.id, createdAt: now, updatedAt: now };
    const error = await applyDocument(doc, await readBody(req));
    if (error) return fail(error);
    await saveOne("documents", doc);
    await logActivity(user.id, `${user.title} lưu ${DOC_TYPES[doc.type].toLowerCase()} "${doc.title}"`, `/tai-lieu?mo=${doc.id}`);
    return ok(doc, 201);
  });
}
