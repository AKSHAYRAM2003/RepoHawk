import { repoProxy } from "@/lib/repoProxy";
export const dynamic = "force-dynamic";

async function forward(req: Request, { params }: { params: Promise<{ id: string; path?: string[] }> }) {
  const { id, path = [] } = await params;
  return repoProxy(req, [id, "blind-spots", ...path].map(encodeURIComponent).join("/"));
}

export const GET = forward;
export const POST = forward;
