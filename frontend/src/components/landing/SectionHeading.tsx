/** Every section opens the same way: its navbar name, then what it is about. */
export default function SectionHeading({
  label,
  title,
  lead,
  className = "",
}: {
  label: string;
  title: string;
  lead?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="inline-flex items-center gap-2 rounded-full border border-current/15 px-3.5 py-1.5 text-sm leading-none">
        <span aria-hidden="true" className="landing-dot size-2 rounded-full" />
        {label}
      </p>
      <h2 className="mt-5 max-w-[760px] font-sans text-4xl leading-none font-normal tracking-[-0.025em] text-balance sm:text-5xl lg:text-6xl">
        {title}
      </h2>
      {lead && <p className="mt-5 max-w-[560px] text-lg leading-7 text-pretty opacity-75">{lead}</p>}
    </div>
  );
}
