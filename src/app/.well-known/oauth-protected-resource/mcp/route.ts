import { SCOPE, originOf, resourceOf } from "@/lib/connect";

/** Cho Claude biết cổng /mcp cần đăng nhập ở đâu */
export async function GET(req: Request) {
  const origin = originOf(req);
  return Response.json({
    resource: resourceOf(origin),
    resource_name: "Văn phòng số Egreen",
    authorization_servers: [origin],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ["header"],
  });
}
