import { NextResponse } from "next/server";

const FASTAPI_URL = process.env.FASTAPI_URL || "http://localhost:8000/api/v1";

/** Forwards a request about one repository to the API with the signed-in user's cookie. */
export async function repoProxy(req: Request, path: string) {
  try {
    const upstream = await fetch(`${FASTAPI_URL}/repos/${path}`, {
      method: req.method,
      headers: { "Content-Type": "application/json", Cookie: req.headers.get("cookie") || "" },
      body: req.method === "POST" ? await req.text() : undefined,
      cache: "no-store",
    });
    return NextResponse.json(await upstream.json().catch(() => ({})), { status: upstream.status });
  } catch (error) {
    console.error("Proxy: failed to reach the API", error);
    return NextResponse.json({ detail: "The server is unreachable" }, { status: 502 });
  }
}
