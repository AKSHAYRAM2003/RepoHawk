import { repoProxy } from "@/lib/repoProxy";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string; runId: string }> }) {
  const { id, runId } = await params;
  return repoProxy(req, `${encodeURIComponent(id)}/scout/${encodeURIComponent(runId)}`);
}
