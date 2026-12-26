export const dynamic = 'force-dynamic';

const FASTAPI_URL = process.env.FASTAPI_URL || "http://localhost:8000/api/v1";

export async function POST(req: Request, { params }: { params: Promise<{ repoId: string; sessionId: string }> }) {
  const { repoId, sessionId } = await params;
  try {
    const r = await fetch(`${FASTAPI_URL}/chat/sessions/${repoId}/${sessionId}/stop`, {
      method: "POST",
      headers: { Cookie: req.headers.get("cookie") || "" },
    });
    return Response.json(await r.json().catch(() => ({})), { status: r.status });
  } catch (err) {
    console.error("Proxy: failed to stop an answer", err);
    return Response.json({ error: "Chat service unreachable" }, { status: 502 });
  }
}
