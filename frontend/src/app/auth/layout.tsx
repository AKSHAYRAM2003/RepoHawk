import { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LogoMark } from "@/components/landing/Navbar";

/** The home page's top bar and hero colours around the sign-in forms. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="landing landing-auth relative flex min-h-screen w-full flex-col font-sans antialiased selection:bg-primary selection:text-on-primary">
      <header className="h-20 px-3 pt-3 sm:px-6">
        <nav
          aria-label="Main"
          className="mx-auto flex h-14 max-w-[1200px] items-center justify-between rounded-full border border-outline-variant/80 bg-surface/95 pr-2 pl-5 shadow-lg shadow-black/5 [.dark_&]:border-white/10"
        >
          <Link href="/" className="flex items-center gap-2.5 rounded-full text-on-surface">
            <LogoMark className="h-7 w-auto" />
            <span className="text-lg tracking-[-0.025em]">RepoHawk</span>
          </Link>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Link
              href="/"
              className="flex h-10 items-center gap-2 rounded-full border border-outline-variant px-4 text-sm text-on-surface transition-colors hover:border-on-surface"
            >
              <ArrowLeft size={16} strokeWidth={1.5} />
              Back to home
            </Link>
          </div>
        </nav>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <div className="auth-card landing-window w-full max-w-md rounded-2xl text-on-surface">
          <div aria-hidden="true" className="landing-window-bar flex h-11 items-center gap-2 px-4">
            {["#ff5f57", "#febc2e", "#28c840"].map((dot) => (
              <span key={dot} className="size-3 rounded-full" style={{ background: dot }} />
            ))}
          </div>
          <div className="p-7 sm:p-10">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
