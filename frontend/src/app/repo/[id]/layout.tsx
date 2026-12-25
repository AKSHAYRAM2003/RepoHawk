import React from "react";
import RepoSidebar from "@/components/dashboard/RepoSidebar";
import PropertiesPanel from "@/components/dashboard/PropertiesPanel";

export default function RepoDashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = React.use(params);

  return (
    <div className="flex h-dvh w-full flex-col md:flex-row bg-surface text-on-surface overflow-hidden">
      {/* LEFT PANE: Navigation & Context — a slide-over on phones */}
      <RepoSidebar repoId={id} />

      {/* CENTER PANE: The Canvas / Logs / Files */}
      <main className="flex-1 relative flex flex-col min-w-0 min-h-0 bg-surface overflow-hidden max-md:isolate">
        {children}
      </main>

      {/* RIGHT PANE: Intelligence & Properties — hidden below xl */}
      <div className="hidden xl:flex flex-shrink-0">
        <PropertiesPanel repoId={id} />
      </div>
    </div>
  );
}
