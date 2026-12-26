export const dynamic = 'force-dynamic';

const FASTAPI_URL = process.env.FASTAPI_URL || "http://localhost:8000/api/v1";

/** Joins an answer that is still being written. */
export async function GET(req: Request, { params }: { params: Promise<{ repoId: string; sessionId: string }> }) {
  const { repoId, sessionId } = await params;
  try {
    const r = await fetch(`${FASTAPI_URL}/chat/sessions/${repoId}/${sessionId}/stream`, {
      cache: "no-store",
      headers: { Cookie: req.headers.get("cookie") || "" },
      signal: req.signal,
    });
    return new Response(r.body, {
      status: r.status,
      headers: {
        "Content-Type": r.headers.get("Content-Type") || "application/json",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    console.error("Proxy: failed to join an answer", err);
    return Response.json({ error: "Chat service unreachable" }, { status: 502 });
  }
}
