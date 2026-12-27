import { McpServer, OAuthError, OAuthErrorCode, createMcpHandler, fromJsonSchema, requireBearerAuth } from "@modelcontextprotocol/server";
import { buildSections, instructions, nowLine } from "@/lib/ai";
import { CLIENT_ID, SCOPE, originOf, readAccess, resourceOf } from "@/lib/connect";
import { ensureDemoData } from "@/lib/demo-data";
import { isDemo } from "@/lib/demo-mode";
import { lookup } from "@/lib/lookup";
import { PEOPLE, type UserId } from "@/lib/types";

/** Cổng cho Claude đọc dữ liệu văn phòng (giao thức MCP). Chỉ có công cụ đọc, không có công cụ nào ghi. */

const SECTIONS = ["projects", "clients", "documents", "tasks", "approvals", "events", "posts"];
const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const reply = (text: string) => ({ content: [{ type: "text" as const, text }] });

const handler = createMcpHandler((ctx) => {
  const user = PEOPLE[ctx.authInfo?.extra?.uid as UserId];
  const server = new McpServer({ name: "Egreen", title: "Văn phòng số Egreen", version: "1.0.0" }, { instructions: instructions(user) });

  server.registerTool(
    "doc_van_phong",
    {
      title: "Đọc tình hình văn phòng",
      description:
        "Đọc dữ liệu mới nhất của Văn phòng số Egreen: dự án đang làm, khách hàng và báo giá, giấy tờ sắp hết hạn, công việc chưa xong, hồ sơ trình duyệt, lịch 14 ngày tới, bảng tin. Gọi công cụ này trước khi trả lời câu hỏi về công việc của công ty. Bỏ trống muc để đọc tất cả.",
      inputSchema: fromJsonSchema<{ muc?: string[] }>({
        type: "object",
        properties: {
          muc: {
            type: "array",
            items: { type: "string", enum: SECTIONS },
            description:
              "Chỉ đọc các mục này: projects (dự án), clients (khách hàng, báo giá), documents (giấy tờ sắp hết hạn), tasks (công việc), approvals (trình duyệt), events (lịch), posts (bảng tin).",
          },
        },
      }),
      annotations: readOnly,
    },
    async ({ muc }) => {
      const sections = (await buildSections()).filter((s) => !muc?.length || muc.includes(s.key));
      return reply([`Người đang hỏi: ${user.name}, ${user.title}. Gọi là "${user.salutation}". ${nowLine()}`, ...sections.map((s) => s.text)].join("\n\n"));
    },
  );

  server.registerTool(
    "tra_cuu",
    {
      title: "Tra cứu chi tiết",
      description:
        "Tìm bản ghi trong Văn phòng số Egreen theo từ khoá và trả về đầy đủ chi tiết: người liên hệ, hạng mục báo giá, đợt thanh toán, chi phí, việc đã xong, tài liệu cũ, ý kiến phê duyệt. Dùng khi doc_van_phong chưa đủ chi tiết.",
      inputSchema: fromJsonSchema<{ tu_khoa: string }>({
        type: "object",
        properties: {
          tu_khoa: { type: "string", minLength: 1, maxLength: 200, description: "Tên khách, mã hoặc tên dự án, số văn bản. Không cần gõ dấu." },
        },
        required: ["tu_khoa"],
      }),
      annotations: readOnly,
    },
    async ({ tu_khoa }) => reply(await lookup(tu_khoa)),
  );
  return server;
});

async function serve(req: Request): Promise<Response> {
  const origin = originOf(req);
  const resource = resourceOf(origin);
  const auth = await requireBearerAuth({
    verifier: {
      async verifyAccessToken(token) {
        const a = await readAccess(token);
        if (!a) throw new OAuthError(OAuthErrorCode.InvalidToken, "Kết nối đã hết hạn hoặc đã bị ngắt.");
        return {
          token,
          clientId: CLIENT_ID,
          scopes: [SCOPE],
          expiresAt: Math.floor(a.exp / 1000),
          resource: new URL(a.aud),
          extra: { uid: a.uid },
        };
      },
    },
    resourceMetadataUrl: `${origin}/.well-known/oauth-protected-resource/mcp`,
    expectedResource: new URL(resource),
  })(req);
  if (auth instanceof Response) return auth;
  if (isDemo()) await ensureDemoData();
  return handler.fetch(req, { authInfo: auth });
}

export { serve as GET, serve as POST, serve as DELETE };
