"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { ThemeToggle } from "../ThemeToggle";
import {
  ChevronDown,
  CircleHelp,
  Layers,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
  Workflow,
} from "lucide-react";

const LINKS = [
  { label: "Features", id: "features", icon: Layers },
  { label: "How it works", id: "how-it-works", icon: Workflow },
  { label: "Use cases", id: "use-cases", icon: Users },
  { label: "Security", id: "security", icon: ShieldCheck },
  { label: "FAQ", id: "faq", icon: CircleHelp },
];

/** The mark, painted with the brand gradient (see --logo-from in globals.css) unless `plain` asks for the current text colour. */
export function LogoMark({ className, plain = false }: { className?: string; plain?: boolean }) {
  const gradient = useId();

  return (
    <svg viewBox="0 0 49 40" fill={plain ? "currentColor" : `url(#${gradient})`} className={className} aria-hidden="true">
      {!plain && (
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--logo-from)" }} />
          <stop offset="1" style={{ stopColor: "var(--logo-to)" }} />
        </linearGradient>
      )}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M17 0C17.5523 0 18 0.447715 18 1V8.39648C18 8.61918 18.2693 8.7307 18.4268 8.57324L26.4141 0.585938C26.7891 0.210936 27.2978 7.97938e-05 27.8281 0H36.5859C36.8511 4.04019e-05 37.1055 0.105468 37.293 0.292969L40.293 3.29297C40.6834 3.68347 40.6834 4.31653 40.293 4.70703L36.4268 8.57324C36.2693 8.73073 36.3808 8.99997 36.6035 9H44.5859C44.8511 9.00004 45.1055 9.10547 45.293 9.29297L48.293 12.293C48.6834 12.6835 48.6834 13.3165 48.293 13.707L44.3535 17.6465C44.1583 17.8417 44.1583 18.1583 44.3535 18.3535L47.5859 21.5859C48.4914 22.4914 49 23.7195 49 25C49 26.2805 48.4913 27.5086 47.5859 28.4141L36.5859 39.4141C36.2109 39.7891 35.7022 39.9999 35.1719 40H32C31.4477 40 31 39.5523 31 39V31.6035C31 31.3808 30.7307 31.2693 30.5732 31.4268L22.5859 39.4141C22.2109 39.7891 21.7022 39.9999 21.1719 40H12.4141C12.1489 40 11.8945 39.8945 11.707 39.707L8.70703 36.707C8.31661 36.3165 8.31661 35.6835 8.70703 35.293L12.5732 31.4268C12.7307 31.2693 12.6192 31 12.3965 31H4.41406C4.1489 31 3.89453 30.8945 3.70703 30.707L0.707031 27.707C0.316606 27.3165 0.316607 26.6835 0.707031 26.293L4.64648 22.3535C4.8417 22.1583 4.8417 21.8417 4.64648 21.6465L1.41406 18.4141C0.508652 17.5086 0 16.2805 0 15C0 13.7195 0.508651 12.4914 1.41406 11.5859L12.4141 0.585938C12.7891 0.210936 13.2978 8.00463e-05 13.8281 0H17ZM20.0713 9C18.7452 9 17.4728 9.52716 16.5352 10.4648L5.85352 21.1465C5.53861 21.4615 5.76165 21.9999 6.20703 22H20.793C21.2383 22.0001 21.4613 22.5386 21.1465 22.8535L13.8535 30.1465C13.5386 30.4615 13.7616 30.9999 14.207 31H28.9287C30.2548 31 31.5272 30.4728 32.4648 29.5352L43.1465 18.8535C43.4417 18.5583 43.2642 18.0663 42.874 18.0059L42.793 18H28.207C27.7616 18 27.5386 17.4615 27.8535 17.1465L35.1465 9.85352C35.4614 9.53855 35.2384 9.00006 34.793 9H20.0713Z"
      />
    </svg>
  );
}

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const header = useRef<HTMLElement>(null);
  // The section a mobile menu link asked for. Jumping while the menu closes does not work:
  // Framer Motion restores the old scroll position when it measures the closing panel.
  const wanted = useRef("");

  // Highlight the link for whichever section is crossing the middle of the screen.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.id;
          if (entry.isIntersecting) setCurrent(id);
          else setCurrent((shown) => (shown === id ? "" : shown));
        }
      },
      { rootMargin: "-45% 0px -54% 0px" }
    );
    for (const { id } of LINKS) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const close = () => {
      setMenuOpen(false);
      setProfileOpen(false);
    };
    const onScroll = () => setScrolled(window.scrollY > 8);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Only one menu can be open at a time; its button takes the focus back.
      header.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
      close();
    };
    const onPointer = (event: PointerEvent) => {
      if (!header.current?.querySelector("nav")?.contains(event.target as Node)) close();
    };
    const wide = window.matchMedia("(min-width: 1024px)");

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    wide.addEventListener("change", close);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
      wide.removeEventListener("change", close);
    };
  }, []);

  // The page behind an open menu should stay put.
  useEffect(() => {
    if (!menuOpen) return;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [menuOpen]);

  const dashboard = `/dashboard/${user?.id || ""}`;
  const name = user?.name || user?.email || "Account";
  const closeMenus = () => {
    setMenuOpen(false);
    setProfileOpen(false);
  };
  const signOut = () => {
    closeMenus();
    logout();
  };
  const menuItem =
    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-on-surface transition-colors hover:bg-surface-container-high";
  const panel =
    "absolute top-[calc(100%+8px)] rounded-3xl border border-outline-variant bg-surface shadow-2xl shadow-black/20";
  const avatar = (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full landing-cta text-white text-sm">
      {name[0].toUpperCase()}
    </span>
  );
  const accountLinks = [
    { label: "Dashboard", href: dashboard, icon: LayoutDashboard },
    { label: "Settings", href: "/settings", icon: Settings },
  ];

  return (
    <header ref={header} className="sticky top-0 z-50 h-20 px-3 pt-3 sm:px-6">
      <MotionConfig reducedMotion="user">
        <AnimatePresence>
          {menuOpen && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 -z-10 bg-[#080c1f]/60 backdrop-blur-sm lg:hidden"
            />
          )}
        </AnimatePresence>

        <nav aria-label="Main" className="relative mx-auto max-w-[1200px]">
          <div
            className={`overflow-hidden rounded-[28px] border border-outline-variant/80 bg-surface/95 backdrop-blur-xl transition-shadow duration-300 [.dark_&]:border-white/10 ${
              scrolled || menuOpen ? "shadow-xl shadow-black/15" : "shadow-lg shadow-black/5"
            }`}
          >
            <div className="flex h-14 items-center justify-between pr-2 pl-5">
              <Link
                href="/"
                onClick={(event) => {
                  event.preventDefault();
                  closeMenus();
                  window.history.replaceState(null, "", "/");
                  window.scrollTo({ top: 0 });
                }}
                className="flex items-center gap-2.5 rounded-full text-on-surface"
              >
                <LogoMark className="h-7 w-auto" />
                <span className="text-lg tracking-[-0.025em]">RepoHawk</span>
              </Link>

              <div className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 lg:flex">
                {LINKS.map((link) => (
                  <a
                    key={link.id}
                    href={`#${link.id}`}
                    aria-current={current === link.id ? "location" : undefined}
                    className="rounded-full px-3.5 py-2 text-sm whitespace-nowrap text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface aria-[current]:bg-linear-to-r aria-[current]:from-[#3a57bb]/15 aria-[current]:to-[#00a195]/20 aria-[current]:text-primary"
                  >
                    {link.label}
                  </a>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <ThemeToggle />

                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={() => setProfileOpen((open) => !open)}
                    aria-expanded={profileOpen}
                    aria-controls="profile-menu"
                    className="hidden items-center gap-2 rounded-full border border-outline-variant py-1 pr-3 pl-1 text-sm text-on-surface transition-colors hover:border-on-surface lg:flex"
                  >
                    {avatar}
                    <span className="max-w-[90px] truncate">{name}</span>
                    <ChevronDown
                      size={14}
                      strokeWidth={1.5}
                      className={`transition-transform ${profileOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                ) : (
                  <Link
                    href="/auth/login"
                    className="btn-brand hidden h-10 items-center rounded-full px-6 text-sm lg:flex"
                  >
                    Sign in
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => setMenuOpen((open) => !open)}
                  aria-expanded={menuOpen}
                  aria-controls="mobile-menu"
                  aria-label={menuOpen ? "Close menu" : "Open menu"}
                  className="btn-brand size-10 rounded-full lg:hidden"
                >
                  {["-translate-y-1", "translate-y-1"].map((offset, i) => (
                    <span
                      key={offset}
                      className={`absolute top-1/2 left-1/2 -mt-px h-0.5 w-4 -translate-x-1/2 rounded-full bg-current transition-[translate,rotate] duration-300 ${
                        menuOpen ? (i ? "-rotate-45" : "rotate-45") : offset
                      }`}
                    />
                  ))}
                </button>
              </div>
            </div>

            {/* The bar itself grows into the menu, so there is one surface from closed to open. */}
            <AnimatePresence
              initial={false}
              onExitComplete={() => {
                const id = wanted.current;
                if (!id) return;
                wanted.current = "";
                window.history.pushState(null, "", `#${id}`);
                document.getElementById(id)?.scrollIntoView();
              }}
            >
              {menuOpen && (
                <motion.div
                  id="mobile-menu"
                  initial={{ height: 0 }}
                  animate={{ height: "auto" }}
                  exit={{ height: 0 }}
                  transition={{ duration: 0.38, ease: [0.32, 0.72, 0, 1] }}
                  className="overflow-hidden lg:hidden"
                >
                  <div className="max-h-[calc(100dvh-24px-58px)] overscroll-contain overflow-y-auto border-t border-outline-variant px-3 pt-2 pb-3">
                    <motion.ul
                      initial="closed"
                      animate="open"
                      exit="closed"
                      variants={{ open: { transition: { staggerChildren: 0.045, delayChildren: 0.08 } } }}
                    >
                      {LINKS.map(({ label, id, icon: Icon }) => (
                        <motion.li
                          key={id}
                          variants={{ closed: { opacity: 0, y: -8 }, open: { opacity: 1, y: 0 } }}
                        >
                          <a
                            href={`#${id}`}
                            onClick={(event) => {
                              event.preventDefault();
                              wanted.current = id;
                              closeMenus();
                            }}
                            aria-current={current === id ? "location" : undefined}
                            className="flex items-center gap-3.5 rounded-2xl p-1.5 text-base tracking-[-0.025em] text-on-surface transition-colors hover:bg-primary/5 aria-[current]:bg-linear-to-r aria-[current]:from-[#3a57bb]/15 aria-[current]:to-[#00a195]/20"
                          >
                            <span className="flex size-9 items-center justify-center text-primary">
                              <Icon size={20} strokeWidth={1.5} />
                            </span>
                            {label}
                          </a>
                        </motion.li>
                      ))}
                    </motion.ul>

                    <div className="mt-2 border-t border-outline-variant pt-3">
                      {isAuthenticated ? (
                        <>
                          <div className="flex items-center gap-3 px-3 pb-2">
                            {avatar}
                            <div className="min-w-0">
                              <p className="truncate text-sm text-on-surface">{name}</p>
                              {user?.email && <p className="truncate text-xs text-outline">{user.email}</p>}
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            {accountLinks.map(({ label, href, icon: Icon }) => (
                              <Link key={label} href={href} onClick={closeMenus} className="flex flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-xs text-on-surface transition-colors hover:bg-surface-container-high">
                                <Icon size={18} strokeWidth={1.5} /> {label}
                              </Link>
                            ))}
                            <button type="button" onClick={signOut} className="flex flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-xs text-on-surface transition-colors hover:bg-surface-container-high">
                              <LogOut size={18} strokeWidth={1.5} /> Log out
                            </button>
                          </div>
                        </>
                      ) : (
                        <Link
                          href="/auth/login"
                          onClick={closeMenus}
                          className="btn-brand flex h-12 items-center justify-center rounded-full text-base"
                        >
                          Sign in
                        </Link>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <AnimatePresence>
            {profileOpen && (
              <motion.div
                id="profile-menu"
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.18 }}
                className={`${panel} right-0 hidden w-64 origin-top-right p-2 lg:block`}
              >
                <div className="border-b border-outline-variant px-3 pt-2 pb-3">
                  <p className="truncate text-sm text-on-surface">{name}</p>
                  {user?.email && <p className="truncate text-xs text-outline">{user.email}</p>}
                </div>
                <div className="pt-2">
                  {accountLinks.map(({ label, href, icon: Icon }) => (
                    <Link key={label} href={href} onClick={closeMenus} className={menuItem}>
                      <Icon size={16} strokeWidth={1.5} /> {label}
                    </Link>
                  ))}
                  <button type="button" onClick={signOut} className={menuItem}>
                    <LogOut size={16} strokeWidth={1.5} /> Log out
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </nav>
      </MotionConfig>
    </header>
  );
}
