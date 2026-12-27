import { redeemCode, refresh } from "@/lib/connect";

const headers = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  const f = new URLSearchParams(await req.text());
  const type = f.get("grant_type");
  if (type !== "authorization_code" && type !== "refresh_token")
    return Response.json({ error: "unsupported_grant_type" }, { status: 400, headers });
  const tokens =
    type === "authorization_code"
      ? await redeemCode(f.get("code"), f.get("code_verifier"), f.get("redirect_uri"))
      : await refresh(f.get("refresh_token"));
  return tokens ? Response.json(tokens, { headers }) : Response.json({ error: "invalid_grant" }, { status: 400, headers });
}
