import Image from "next/image";
import AgentIntro from "@/components/agents/AgentIntro";

export type Agent = "scout" | "blind-spots" | "backpack";

export default function AgentIcon({ agent, size }: { agent: Agent; size: number }) {
  return <Image src={`/images/agents/${agent}.webp`} alt="" width={size} height={size} loading="eager" className="shrink-0" />;
}

/** The top of each agent's page. */
export function AgentHeader({ agent, title, children }: { agent: Agent; title: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-4">
      <AgentIcon agent={agent} size={72} />
      <div>
        <h1 className="text-2xl leading-tight tracking-[-0.03em] text-on-surface">{title}</h1>
        <p className="mt-1 text-sm text-on-surface-variant">{children}</p>
        <AgentIntro agent={agent} />
      </div>
    </div>
  );
}
