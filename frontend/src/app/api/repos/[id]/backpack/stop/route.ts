import { repoProxy } from "@/lib/repoProxy";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return repoProxy(req, `${encodeURIComponent(id)}/backpack/stop`);
}
