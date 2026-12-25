"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Code, FileArchive, Lock, PencilOff, ShieldQuestion } from "lucide-react";
import SectionHeading from "./SectionHeading";

const FAQ = [
  {
    icon: Code,
    question: "Which languages does it work with?",
    answer: "Python, JavaScript and TypeScript show parts and the links between them. Other languages show parts without links.",
  },
  {
    icon: FileArchive,
    question: "My code is not on GitHub. Can I still use it?",
    answer: "Yes. Upload the project as a .zip or .tar.gz file of up to 50 MB.",
  },
  {
    icon: PencilOff,
    question: "Will it change my code?",
    answer: "No. Chat, Scout and Blind Spots only read. You decide what to change.",
  },
  {
    icon: ShieldQuestion,
    question: "Can I trust what it says?",
    answer: "Parts and links come from the code, and each link names its file. Descriptions and answers are written by AI and can be wrong, so open the files and check.",
  },
  {
    icon: Lock,
    question: "Who can see my Blind Spots results?",
    answer: "Only you.",
  },
];

/** Questions on the left, the chosen answer large on the right. On small screens it opens in place. */
export default function Faq() {
  const [open, setOpen] = useState(0);
  const { icon: Icon, question, answer } = FAQ[open];

  return (
    <section id="faq" className="landing-band py-24 md:py-32">
      <div className="mx-auto max-w-[1248px] px-6">
        <SectionHeading label="FAQ" title="Questions people ask first" />

        <div className="mt-14 grid gap-5 lg:grid-cols-2">
          <ul className="flex flex-col gap-2">
            {FAQ.map((item, i) => (
              <li key={item.question}>
                <button
                  type="button"
                  onClick={() => setOpen(i)}
                  aria-expanded={open === i}
                  className="landing-card group flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-lg transition-colors aria-expanded:border-primary! aria-expanded:bg-linear-to-r! aria-expanded:from-[#3a57bb] aria-expanded:to-[#007d73] aria-expanded:text-white"
                >
                  {item.question}
                  <ArrowRight
                    size={18}
                    strokeWidth={1.5}
                    className="shrink-0 transition-[rotate] max-lg:group-aria-expanded:rotate-90"
                  />
                </button>
                {open === i && <p className="px-6 py-4 text-base leading-7 text-on-surface-variant lg:hidden">{item.answer}</p>}
              </li>
            ))}
          </ul>

          <div className="landing-night relative hidden overflow-hidden rounded-2xl p-12 text-white lg:flex lg:flex-col lg:justify-center" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={question}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                <Icon size={40} strokeWidth={1.25} className="text-[#5fd8bb]" />
                <p className="mt-8 text-base text-white/60">{question}</p>
                <p className="mt-3 text-3xl leading-[1.3] tracking-[-0.025em] text-pretty">{answer}</p>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
