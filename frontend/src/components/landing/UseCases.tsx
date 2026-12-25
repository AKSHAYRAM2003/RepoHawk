import { Compass, Eye, FileImage, Map as MapIcon } from "lucide-react";
import SectionHeading from "./SectionHeading";

// The examples are from microblog, the project the demos use.
const USE_CASES = [
  {
    icon: MapIcon,
    tool: "Architecture map and chat",
    title: "Your first week on a codebase",
    text: "Start from the map, then ask how sign-in or billing works and read the files it names.",
    ask: "How does sign-in work?",
    result: ["app/auth/routes.py", "app/models.py"],
    wide: true,
  },
  {
    icon: Compass,
    tool: "Scout",
    title: "A ticket in unfamiliar code",
    text: "Give Scout the task. It lists the files to change, what could break and the tests to add.",
    ask: "Add rate limiting to login",
    result: ["app/auth/routes.py", "config.py"],
  },
  {
    icon: Eye,
    tool: "Blind Spots",
    title: "Keeping up after merges",
    text: "Turn on watching, and RepoHawk asks you about important code that changed.",
    ask: "What does get_progress() return?",
    result: ["app/models.py"],
  },
  {
    icon: FileImage,
    tool: "Export",
    title: "Explaining it to someone else",
    text: "Save the diagram as an image for your notes, or copy a Scout plan into the issue.",
    ask: "Export the diagram",
    result: ["PNG image", "Scout plan"],
    wide: true,
  },
];

export default function UseCases() {
  return (
    <section id="use-cases" className="mx-auto max-w-[1248px] px-6 py-24 md:py-32">
      <SectionHeading label="Use cases" title="When you need it" lead="Four moments where reading file by file is too slow." />
      <ul className="mt-14 grid gap-5 lg:grid-cols-5">
        {USE_CASES.map((item) => (
          <li
            key={item.title}
            className={`landing-card landing-card-lift flex flex-col overflow-hidden ${item.wide ? "lg:col-span-3" : "lg:col-span-2"}`}
          >
            <div className="p-7">
              <p className="flex items-center gap-2 text-sm text-primary">
                <item.icon size={18} strokeWidth={1.5} />
                {item.tool}
              </p>
              <h3 className="mt-4 font-sans text-2xl leading-8 font-normal tracking-[-0.025em]">{item.title}</h3>
              <p className="mt-2 max-w-[460px] text-base leading-6 text-pretty text-on-surface-variant">{item.text}</p>
            </div>
            <div className="landing-example mt-auto px-7 py-6">
              <p className="landing-card w-fit max-w-full rounded-2xl! rounded-bl-md! px-4 py-2.5 text-sm">{item.ask}</p>
              <ul className="mt-3 flex flex-wrap justify-end gap-2">
                {item.result.map((file) => (
                  <li key={file} className="rounded-lg bg-primary px-3 py-1.5 font-mono text-xs text-on-primary">
                    {file}
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
