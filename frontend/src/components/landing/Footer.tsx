import { LogoMark } from "./Navbar";

// Add an href to each entry once its page exists. Without one it shows as plain text.
const LINKS: { label: string; href?: string }[] = [
  { label: "Privacy" },
  { label: "Terms" },
  { label: "Twitter" },
  { label: "GitHub" },
];

export default function Footer() {
  return (
    <footer className="mx-auto flex w-full max-w-[1248px] flex-col gap-6 px-6 py-10 text-sm text-on-surface-variant sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-2.5">
        <LogoMark className="h-5 w-auto" />© 2026 RepoHawk
      </p>
      <ul className="flex flex-wrap gap-x-8 gap-y-3">
        {LINKS.map((link) => (
          <li key={link.label}>
            <a href={link.href} className="transition-colors hover:text-on-surface">
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </footer>
  );
}
