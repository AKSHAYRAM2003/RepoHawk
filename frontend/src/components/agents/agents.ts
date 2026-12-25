import type { Agent } from "@/components/dashboard/AgentIcon";

interface AgentCopy {
  name: string;
  /** One line for the landing page. */
  line: string;
  headline: string;
  when: string;
  captions: { title: string; text: string }[];
  start: string;
}

export const AGENTS: Record<Agent, AgentCopy> = {
  scout: {
    name: "Scout",
    line: "Give it a task. It reads the code and tells you which files to change, before you touch anything.",
    headline: "Scout plans the change for you",
    when: "Use it when you have a task or an issue and don\u2019t know where to start.",
    captions: [
      { title: "Describe the task", text: "One sentence is enough. You can also paste an issue." },
      { title: "Scout reads the code", text: "It opens the files that matter and shows each step." },
      { title: "You get a brief", text: "Files to change, what could break and tests to add. Scout never edits your code." },
    ],
    start: "Give Scout a task",
  },
  "blind-spots": {
    name: "Blind Spots",
    line: "It finds the important code you haven\u2019t shown you understand, then asks you one question about it.",
    headline: "Find the code you don\u2019t know yet",
    when: "Use it when you join a project, or before you review someone\u2019s change.",
    captions: [
      { title: "See what matters", text: "Important files are coloured by how well you have shown you know them." },
      { title: "Answer one question", text: "It is about a real file, and the code itself holds the answer." },
      { title: "Watch it turn green", text: "Two right answers turn a file green. Only you can see your results." },
    ],
    start: "Find my blind spots",
  },
  backpack: {
    name: "Backpack",
    line: "It packs a whole repository into one text that fits the AI chat you already use.",
    headline: "Take your code to any AI chat",
    when: "Use it when you want ChatGPT, Claude or Gemini to understand your project.",
    captions: [
      { title: "Choose a size", text: "Pick the whole repository or one folder, and how much your AI can read." },
      { title: "Backpack packs it", text: "Important files go in full and the rest as outlines. Private files such as .env stay out." },
      { title: "Copy and paste", text: "Paste the text into your chat, or attach the download." },
    ],
    start: "Pack this repository",
  },
};
