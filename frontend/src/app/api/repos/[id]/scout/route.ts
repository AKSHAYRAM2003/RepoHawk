import { repoProxy } from "@/lib/repoProxy";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function forward(req: Request, { params }: Context) {
  const { id } = await params;
  return repoProxy(req, `${encodeURIComponent(id)}/scout`);
}

export const GET = forward;
export const POST = forward;
