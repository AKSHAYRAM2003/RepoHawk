import { useKept } from "@/stores/kept";

export interface Pack {
  text: string;
  tokens: number;
  budget: number;
  filename: string;
  full: { path: string; tokens: number }[];
  outlined: string[];
  left_out: { path: string; why: string }[];
  left_out_count: number;
  masked: number;
}

export interface PackRun {
  budget: number;
  folder: string;
  folders: string[];
  pack: Pack | null;
  error: string | null;
  busy: boolean;
  stopped: boolean;
}

const NEW_RUN: PackRun = {
  budget: 128000, folder: "", folders: [], pack: null, error: null, busy: false, stopped: false,
};

export const usePackRun = (repoId: string) => useKept((kept) => kept.packs[repoId] ?? NEW_RUN);

export const updatePackRun = (repoId: string, change: Partial<PackRun>) =>
  useKept.setState(({ packs }) => ({ packs: { ...packs, [repoId]: { ...(packs[repoId] ?? NEW_RUN), ...change } } }));

/** Packs a repository. Runs outside the page, so it finishes whichever menu is open. */
export async function startPack(repoId: string, budget: number, folder: string) {
  const update = (change: Partial<PackRun>) => updatePackRun(repoId, change);
  update({ busy: true, error: null, stopped: false });
  try {
    const res = await fetch(`/api/repos/${repoId}/backpack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ budget, folder }),
    });
    const reply = await res.json();
    if (reply.stopped) update({ stopped: true });
    else if (res.ok) update({ pack: reply });
    else update({ error: typeof reply.detail === "string" ? reply.detail : "Packing did not work. Try again." });
  } catch {
    update({ error: "The server could not be reached. Try again." });
  } finally {
    update({ busy: false });
  }
}

/** The pack request itself then comes back as stopped. */
export async function stopPack(repoId: string) {
  const res = await fetch(`/api/repos/${repoId}/backpack/stop`, { method: "POST" }).catch(() => null);
  if (!res?.ok) updatePackRun(repoId, { error: "Packing could not be stopped. Try again." });
}
