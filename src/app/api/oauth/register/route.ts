import { readBody } from "@/lib/api";
import { CLIENT_ID, SCOPE, isCallback } from "@/lib/connect";

/** Claude tự đăng ký trước khi xin quyền. Chỉ nhận địa chỉ trả về của claude.ai nên không cần lưu gì. */
export async function POST(req: Request) {
  const b = await readBody<{ redirect_uris?: unknown; client_name?: unknown }>(req);
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris : [];
  if (!uris.length || !uris.every(isCallback))
    return Response.json({ error: "invalid_redirect_uri", error_description: "Chỉ nhận kết nối từ claude.ai." }, { status: 400 });
  return Response.json(
    {
      client_id: CLIENT_ID,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: typeof b.client_name === "string" ? b.client_name.slice(0, 100) : "Claude",
      redirect_uris: uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: SCOPE,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
