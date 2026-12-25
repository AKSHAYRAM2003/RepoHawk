import type { Metadata } from "next";
import Navbar, { LogoMark } from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";
import Features from "@/components/landing/Features";
import Footer from "@/components/landing/Footer";
import AnalyzeCTA from "@/components/landing/AnalyzeCTA";
import SectionHeading from "@/components/landing/SectionHeading";
import Agents from "@/components/landing/Agents";
import HowItWorks from "@/components/landing/HowItWorks";
import UseCases from "@/components/landing/UseCases";
import Faq from "@/components/landing/Faq";
import BackToTop from "@/components/landing/BackToTop";
import { Eye, Send, Trash2, UserRound } from "lucide-react";

export const metadata: Metadata = {
  title: "RepoHawk: see how your codebase fits together",
  description:
    "RepoHawk reads your repository, draws its architecture, and answers your questions by pointing to the code.",
};

const SECURITY = [
  {
    icon: Eye,
    title: "Read only",
    text: "Chat and Scout can read your files. They cannot edit, run or push them.",
  },
  {
    icon: UserRound,
    title: "Tied to your account",
    text: "Your repositories, diagrams and chats open only when you are signed in as you.",
  },
  {
    icon: Trash2,
    title: "Delete means delete",
    text: "Delete a repository and its copy of your code, diagrams, chats and search index go with it.",
  },
  {
    icon: Send,
    title: "What leaves the server",
    text: "To answer questions and describe parts, pieces of your code are sent to an AI model provider, and may be logged by the tracing service used to debug answers. Do not add code that must never leave your network.",
  },
];

export default function Home() {
  return (
    <div className="landing min-h-screen bg-surface font-sans text-on-surface antialiased selection:bg-primary selection:text-on-primary">
      <Navbar />

      <main>
        <Hero />
        <Features />
        <Agents />

        <HowItWorks />
        <UseCases />

        <section id="security" className="landing-night py-24 text-white md:py-32">
          <div className="mx-auto max-w-[1248px] px-6">
            <SectionHeading
              label="Security"
              title="Your code stays yours"
              lead="What RepoHawk does with a repository, in plain words."
            />
            <ul className="mt-14 grid gap-px overflow-hidden rounded-2xl bg-white/15 sm:grid-cols-2 lg:grid-cols-4">
              {SECURITY.map((item) => (
                <li key={item.title} className="bg-[#0f1636] p-7">
                  <item.icon size={24} strokeWidth={1.5} className="text-[#5fd8bb]" />
                  <h3 className="mt-8 font-sans text-xl leading-7 font-normal">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-pretty text-white/75">{item.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <Faq />

        <section className="mx-auto max-w-[1248px] px-6 pt-20 pb-6 md:pt-24">
          <div className="landing-night relative overflow-clip rounded-2xl px-6 py-20 text-white md:px-16 md:py-28">
            <LogoMark plain className="landing-mark absolute -right-10 -bottom-24 hidden h-[520px] w-auto text-white/5 md:block" />
            <div className="relative">
              <h2 className="max-w-[560px] font-sans text-4xl leading-none font-normal tracking-[-0.025em] text-balance sm:text-5xl lg:text-6xl">
                Start with one repository
              </h2>
              <p className="mt-6 max-w-[400px] text-lg leading-7 text-pretty text-white/80">
                Pick the one you know least about and see what it looks like.
              </p>
              <div className="mt-8">
                <AnalyzeCTA />
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
      <BackToTop />
    </div>
  );
}
