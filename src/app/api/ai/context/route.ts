import type { NextRequest } from "next/server";
import { ok, withUser } from "@/lib/api";
import { buildSections, instructions, nowLine } from "@/lib/ai";

/** Chỉ dẫn và dữ liệu theo mục, để soạn nội dung hỏi trên claude.ai */
export async function GET(req: NextRequest) {
  return withUser(req, async (user) =>
    ok({ instructions: `${instructions(user)}\n\n${nowLine()}`, sections: await buildSections() }),
  );
}
