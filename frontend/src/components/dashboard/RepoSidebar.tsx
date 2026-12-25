"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FolderGit2,
  Search,
  FileCode2,
  Settings,
  ChevronDown,
  User,
  LogOut,
  Sun,
  Moon,
  Monitor,
  Palette,
  Camera,
  Settings2,
  Bell,
  Shield,
  FileText,
  GitBranch,
  Globe,
  CheckCircle,
  Loader2,
  Trash2,
  Eye,
  EyeOff,
  Activity,
  Backpack,
  SquarePen,
  Workflow,
  Package,
  SquareTerminal,
  Menu,
  PanelLeft,
  type LucideIcon
} from "lucide-react";
import { sileo } from "sileo";
import { useTheme } from "@/components/ThemeProvider";
import { useAuth } from "@/contexts/AuthContext";
import { useToastPosition } from "@/contexts/ToastContext";
import { LogoMark } from "@/components/landing/Navbar";
import AgentIcon, { type Agent } from "./AgentIcon";
import ReadmeGeneratorModal from "./ReadmeGeneratorModal";
import SearchModal from "./SearchModal";
import NotificationBell from "@/components/notifications/NotificationBell";
import NotificationToggle from "@/components/notifications/NotificationToggle";


interface RepoSidebarProps {
  repoId?: string;
}

interface MenuItem {
  name: string;
  href?: string;
  onClick?: () => void;
  icon?: LucideIcon;
  agent?: Agent;
  hint?: string;
}

interface MenuGroup {
  section?: string;
  items: MenuItem[];
}

export default function RepoSidebar({ repoId }: RepoSidebarProps) {
  const pathname = usePathname();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [activeRepoId, setActiveRepoId] = useState<string | undefined>(repoId);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [settingsTab, setSettingsTab] = useState("general");
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [passwordOld, setPasswordOld] = useState("");
  const [passwordNew, setPasswordNew] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [sessions, setSessions] = useState<{ id: string; user_agent: string | null; ip_address: string | null; is_active: boolean; last_active_at: string; created_at: string }[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [isReadmeModalOpen, setIsReadmeModalOpen] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [githubConnected, setGitHubConnected] = useState(false);
  const [githubLogin, setGitHubLogin] = useState("");
  const [reposCount, setReposCount] = useState(0);
  const [githubLoading, setGitHubLoading] = useState(false);
  const { resolvedTheme, theme, setTheme } = useTheme();
  const { user, logout, updateProfile } = useAuth();
  const { toastPosition, setToastPosition } = useToastPosition();
  const [linkLoading, setLinkLoading] = useState(false);
  const [unlinkLoading, setUnlinkLoading] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState({
    push_events: false,
    pull_requests: false,
    analysis_complete: true,
    analysis_failed: true,
    in_app: true,
    email: false,
  });

  // Fetch sessions when security tab opens
  useEffect(() => {
    if (settingsTab !== "security") return;
    (async () => {
      setSessionsLoading(true);
      try {
        const res = await fetch("/api/auth/sessions");
        if (res.ok) {
          const data = await res.json();
          setSessions(data);
        }
      } catch {
        // ignore
      } finally {
        setSessionsLoading(false);
      }
    })();
  }, [settingsTab]);

  // Listen for global Cmd+K / Ctrl+K keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Sync or retrieve last active repository ID from local storage
  useEffect(() => {
    if (typeof window !== "undefined") {
      if (repoId) {
        localStorage.setItem("repohawk_last_active_repo", repoId);
        if (activeRepoId !== repoId) {
          setActiveRepoId(repoId);
        }
      } else {
        const lastId = localStorage.getItem("repohawk_last_active_repo");
        if (lastId && activeRepoId !== lastId) {
          setActiveRepoId(lastId);
        }
      }
    }
  }, [repoId, activeRepoId]);

  // Fetch GitHub connection status for the settings modal
  useEffect(() => {
    if (!isSettingsModalOpen) return;
    setGitHubLoading(true);
    fetch("/api/github/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        setGitHubConnected(data.connected);
        if (data.connected && data.installation) {
          setGitHubLogin(data.installation.account_login);
          setReposCount(data.installation.repos?.length || 0);
        }
      })
      .catch(() => setGitHubConnected(false))
      .finally(() => setGitHubLoading(false));
    fetch("/api/notifications/preferences")
      .then((r) => r.json())
      .then((data) => setNotifPrefs(data))
      .catch(() => {});
  }, [isSettingsModalOpen]);

  useEffect(() => {
    if (isProfileModalOpen) {
      setDisplayName(user?.name || "");
    }
  }, [isProfileModalOpen, user?.name]);

  const handleThemeChange = (value: "light" | "dark" | "system") => {
    const labels = { light: "Light", dark: "Dark", system: "System" };
    setTheme(value);
    sileo.success({ title: `Switched to ${labels[value]} mode`, description: "Theme preference saved" });
  };

  const toggleNotif = async (key: string, label: string) => {
    const newValue = !(notifPrefs as any)[key];
    setNotifPrefs((prev) => ({ ...prev, [key]: newValue }));
    try {
      await fetch("/api/notifications/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: newValue }),
      });
      const descs: Record<string, string> = {
        push_events: "Get notified when code is pushed to your repos",
        pull_requests: "Architecture impact summaries for new PRs",
        analysis_complete: "Alerts when repo analysis finishes",
        analysis_failed: "Alerts when repo analysis encounters an error",
        in_app: "Notifications appear in the sidebar panel",
        email: "Notifications sent to your email address",
      };
      sileo.success({ title: newValue ? `${label} turned on` : `${label} turned off`, description: descs[key] || "" });
    } catch {
      setNotifPrefs((prev) => ({ ...prev, [key]: !newValue }));
    }
  };

  useEffect(() => {
    if (!isDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setIsDrawerOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isDrawerOpen]);

  const repoHref = (path = "") => (activeRepoId ? `/repo/${activeRepoId}${path}` : undefined);

  const menuItems: MenuGroup[] = [
    { items: [
      { name: "New repository", href: `/new-repo/${user?.id || ""}`, icon: SquarePen },
      { name: "Search code", icon: Search, onClick: activeRepoId ? () => setIsSearchModalOpen(true) : undefined, hint: "⌘K" },
      { name: "Repositories", href: `/dashboard/${user?.id || ""}`, icon: FolderGit2 },
      { name: "Observability", href: "/observability", icon: Activity }
    ]},
    { section: "This repository", items: [
      { name: "Architecture", href: repoHref(), icon: Workflow },
      { name: "Files", href: repoHref("/files"), icon: FileCode2 },
      { name: "Dependencies", href: repoHref("/dependencies"), icon: Package },
      { name: "Logs", href: repoHref("/logs"), icon: SquareTerminal },
      { name: "Write README", icon: FileText, onClick: activeRepoId ? () => setIsReadmeModalOpen(true) : undefined }
    ]},
    { section: "Agents", items: [
      { name: "Scout", href: repoHref("/scout"), agent: "scout" },
      { name: "Blind Spots", href: repoHref("/blind-spots"), agent: "blind-spots" },
      { name: "Backpack", href: repoHref("/backpack"), agent: "backpack" }
    ]}
  ];

  const renderItem = (item: MenuItem) => {
    const Icon = item.icon;
    const active = !!item.href && pathname === item.href;
    const row = `flex w-full items-center gap-3 rounded-lg px-2 h-10 text-[15px] text-on-surface transition-colors ${
      isCollapsed ? "md:justify-center" : ""
    }`;
    const content = (
      <>
        <span className="flex w-6 shrink-0 justify-center">
          {item.agent ? <AgentIcon agent={item.agent} size={26} /> : Icon && <Icon size={20} strokeWidth={1.75} />}
        </span>
        <span className={`truncate ${isCollapsed ? "md:sr-only" : ""}`}>{item.name}</span>
        {item.hint && !isCollapsed && (
          <kbd className="ml-auto hidden font-sans text-xs text-on-surface-variant md:inline">{item.hint}</kbd>
        )}
      </>
    );
    const title = isCollapsed ? item.name : undefined;

    if (item.href) {
      return (
        <Link
          href={item.href}
          title={title}
          aria-current={active ? "page" : undefined}
          onClick={() => setIsDrawerOpen(false)}
          className={`${row} ${active ? "active-primary" : "hover-surface"}`}
        >
          {content}
        </Link>
      );
    }
    return (
      <button
        type="button"
        disabled={!item.onClick}
        title={item.onClick ? title : "Open a repository first"}
        onClick={() => {
          setIsDrawerOpen(false);
          item.onClick?.();
        }}
        className={`${row} cursor-pointer text-left disabled:cursor-not-allowed disabled:opacity-40 ${item.onClick ? "hover-surface" : ""}`}
      >
        {content}
      </button>
    );
  };

  return (
    <>
    {/* Phones: a bar with the menu button; the sidebar slides over the page. */}
    <div className="flex h-14 shrink-0 items-center gap-2 border-b border-outline-variant px-3 md:hidden">
      <button
        type="button"
        onClick={() => setIsDrawerOpen(true)}
        aria-label="Open menu"
        aria-expanded={isDrawerOpen}
        className="grid h-11 w-11 place-items-center rounded-lg hover-surface"
      >
        <Menu size={20} strokeWidth={1.75} />
      </button>
      <LogoMark className="h-6 w-auto" />
      <span className="text-lg tracking-[-0.025em]">RepoHawk</span>
    </div>
    {isDrawerOpen && (
      <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setIsDrawerOpen(false)} />
    )}

    <aside
      className={`flex shrink-0 flex-col bg-[var(--sidebar)] text-on-surface max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:w-72 md:relative md:border-r md:border-outline-variant md:transition-[width] md:duration-200 ${
        isDrawerOpen ? "" : "max-md:hidden"
      } ${isCollapsed ? "md:w-16" : "md:w-64"}`}
    >
      {/* Header */}
      <div className={`flex shrink-0 items-center gap-1 px-3 pt-3 pb-2 ${isCollapsed ? "md:flex-col" : ""}`}>
        <Link
          href={`/dashboard/${user?.id || ""}`}
          className={`mr-auto flex items-center gap-2 px-1 ${isCollapsed ? "md:mr-0 md:mb-2" : ""}`}
        >
          <LogoMark className="h-6 w-auto shrink-0" />
          <span className={`text-lg tracking-[-0.025em] ${isCollapsed ? "md:sr-only" : ""}`}>RepoHawk</span>
        </Link>
        <NotificationBell />
        <button
          type="button"
          onClick={() => (isDrawerOpen ? setIsDrawerOpen(false) : setIsCollapsed(!isCollapsed))}
          className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-on-surface-variant hover-surface"
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <PanelLeft size={18} strokeWidth={1.75} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-2 scrollbar-hide">
        {menuItems.map((group) => (
          (!group.section || activeRepoId) && (
            <div key={group.section ?? "main"}>
              {group.section && !isCollapsed && (
                <p className="px-2 pb-1.5 text-[13px] text-on-surface-variant">{group.section}</p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => <li key={item.name}>{renderItem(item)}</li>)}
              </ul>
            </div>
          )
        ))}
      </nav>

      {/* User Profile Footer */}
      <div className="relative p-3 shrink-0">
        <button
          onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
          className={`flex items-center w-full ${isCollapsed ? "justify-center" : "justify-between"} p-2 rounded-lg cursor-pointer hover-surface transition-colors`}
        >
          <div className="flex items-center gap-3">
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-gradient-to-r from-[#3a57bb] to-[#007d73] flex items-center justify-center text-white font-bold text-sm shrink-0">
                {(user?.name || user?.email || "U")[0].toUpperCase()}
              </div>
            )}
            {!isCollapsed && (
              <div className="flex flex-col items-start min-w-0">
                <span className="text-sm font-semibold text-on-surface truncate">{user?.name || user?.email || "User"}</span>
                <span className="text-[11px] text-on-surface-variant truncate">{user?.email || ""}</span>
              </div>
            )}
          </div>
          {!isCollapsed && <ChevronDown size={16} className="text-on-surface-variant flex-shrink-0" />}
        </button>

        {/* Profile Popover */}
        {isProfileMenuOpen && (
          <>
            <div 
              className="fixed inset-0 z-40" 
              onClick={() => setIsProfileMenuOpen(false)} 
            />
            <div 
              className="absolute bottom-full left-3 mb-2 w-56 rounded-xl border border-outline-variant bg-surface-container-high shadow-lg z-50 overflow-hidden"
            >
              <div className="p-3 border-b border-outline-variant">
                <p className="text-sm font-semibold text-on-surface">{user?.name || user?.email || "User"}</p>
                <p className="text-xs text-on-surface-variant">{user?.email || ""}</p>
                {user?.github_username && (
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="text-on-surface-variant">
                      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z"/>
                    </svg>
                    <span className="text-[11px] text-on-surface-variant">@{user.github_username}</span>
                  </div>
                )}
              </div>
              <div className="p-1">
                <button 
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-on-surface hover-surface rounded-lg transition-colors"
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    setIsProfileModalOpen(true);
                  }}
                >
                  <User size={16} className="text-on-surface-variant" />
                  Profile
                </button>
                <button 
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-on-surface hover-surface rounded-lg transition-colors"
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    setIsSettingsModalOpen(true);
                  }}
                >
                  <Settings size={16} className="text-on-surface-variant" />
                  Settings
                </button>
              </div>
              <div className="p-1 border-t border-outline-variant">
                  <button 
                    className="w-full flex items-center gap-3 px-3 py-2 text-sm text-[rgb(244,63,94)] hover:bg-[rgba(244,63,94,0.1)] rounded-lg transition-colors"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      logout();
                    }}
                  >
                  <LogOut size={16} />
                  Log out
                </button>
              </div>
            </div>
          </>
        )}
      </div>

    </aside>

      {/* Settings Modal */}
      {isSettingsModalOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4"
          onClick={() => setIsSettingsModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-surface-container border border-outline-variant rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant">
              <h2 className="text-xl font-bold text-on-surface">Settings</h2>
              <button 
                onClick={() => setIsSettingsModalOpen(false)}
                className="p-2 text-on-surface-variant hover-surface rounded-lg transition-colors leading-none"
              >
                ×
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex flex-1 overflow-hidden bg-surface-container">
              {/* Settings Sidebar */}
              <div className="w-48 sm:w-56 border-r border-outline-variant bg-surface-container-low p-3 space-y-1 overflow-y-auto hidden sm:block">
                <button
                  onClick={() => setSettingsTab("general")}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                    settingsTab === "general" ? "bg-surface-high text-on-surface font-medium" : "text-on-surface-variant hover:bg-surface-high"
                  }`}
                >
                  <Settings2 size={16} />
                  General
                </button>
                <button
                  onClick={() => setSettingsTab("appearance")}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                    settingsTab === "appearance" ? "bg-surface-high text-on-surface font-medium" : "text-on-surface-variant hover:bg-surface-high"
                  }`}
                >
                  <Palette size={16} />
                  Appearance
                </button>
                <button
                  onClick={() => setSettingsTab("notifications")}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                    settingsTab === "notifications" ? "bg-surface-high text-on-surface font-medium" : "text-on-surface-variant hover:bg-surface-high"
                  }`}
                >
                  <Bell size={16} />
                  Notifications
                </button>
                <button
                  onClick={() => setSettingsTab("security")}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                    settingsTab === "security" ? "bg-surface-high text-on-surface font-medium" : "text-on-surface-variant hover:bg-surface-high"
                  }`}
                >
                  <Shield size={16} />
                  Security
                </button>
              </div>

              {/* Settings Content */}
              <div className="flex-1 p-6 overflow-y-auto">
                {settingsTab === "appearance" && (
                  <section className="space-y-6 max-w-2xl mx-auto">
                    <div className="flex items-center gap-3 pb-4 border-b border-outline-variant">
                      <div>
                        <h3 className="text-lg font-bold text-on-surface">Appearance</h3>
                        <p className="text-sm text-on-surface-variant">Customize the look and feel of the application.</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
                      {[
                        { value: "light", label: "Light", icon: Sun, desc: "Clean bright interface" },
                        { value: "dark", label: "Dark", icon: Moon, desc: "Easy on the eyes" },
                        { value: "system", label: "System", icon: Monitor, desc: "Follows your OS setting" },
                      ].map(({ value, label, icon: Icon, desc }) => {
                        const isActive = theme === value;
                        return (
                          <button
                            key={value}
                            onClick={() => handleThemeChange(value as "light" | "dark" | "system")}
                            className="relative flex flex-col items-start gap-3 p-4 rounded-2xl border text-left transition-all hover:-translate-y-0.5"
                            style={{
                              borderColor: isActive
                                ? "var(--primary)"
                                : "var(--outline-variant)",
                              background: isActive
                                ? "color-mix(in srgb, var(--primary) 6%, var(--surface-container-low))"
                                : "var(--surface-container-low)",
                              boxShadow: isActive
                                ? "0 0 0 1px var(--primary)"
                                : "none",
                            }}
                          >
                            {isActive && (
                              <div
                                className="absolute top-3 right-3 w-2 h-2 rounded-full"
                                style={{ background: "var(--primary)" }}
                              />
                            )}
                            <div
                              className="w-9 h-9 rounded-xl flex items-center justify-center"
                              style={{
                                background: isActive
                                  ? "color-mix(in srgb, var(--primary) 15%, transparent)"
                                  : "color-mix(in srgb, var(--on-surface) 6%, transparent)",
                                color: isActive ? "var(--primary)" : "var(--on-surface-variant)",
                              }}
                            >
                              <Icon size={18} />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-on-surface">{label}</p>
                              <p className="text-xs text-on-surface-variant mt-0.5">{desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {/* Live preview strip */}
                    <div
                      className="flex items-center gap-3 mt-4 p-4 rounded-xl border border-outline-variant"
                      style={{ background: "color-mix(in srgb, var(--on-surface) 3%, transparent)" }}
                    >
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center"
                        style={{ background: "color-mix(in srgb, var(--primary) 15%, transparent)", color: "var(--primary)" }}
                      >
                        {resolvedTheme === "dark" ? <Moon size={16} /> : <Sun size={16} />}
                      </div>
                      <div>
                        <p className="text-sm text-on-surface font-medium">Preview active</p>
                        <p className="text-xs text-on-surface-variant">
                          Currently using <span className="font-semibold">{resolvedTheme}</span> mode
                          {theme === "system" && " (system preference)"}
                        </p>
                      </div>
                    </div>
                  </section>
                )}
                
                {settingsTab === "notifications" && (
                  <section className="space-y-6 max-w-2xl mx-auto">
                    <div className="flex items-center gap-3 pb-4 border-b border-outline-variant">
                      <Bell size={20} style={{ color: "var(--primary)" }} />
                      <div>
                        <h3 className="text-lg font-bold text-on-surface">Notifications</h3>
                        <p className="text-sm text-on-surface-variant">Manage your notification preferences.</p>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <p className="text-sm text-on-surface-variant">Events</p>
                      <div className="space-y-3 mt-3">
                        <NotificationToggle
                          label="Push events"
                          desc="Notify when new code is pushed to a connected repo"
                          value={notifPrefs.push_events}
                          onChange={() => toggleNotif("push_events", "Push events")}
                        />
                        <NotificationToggle
                          label="Pull requests"
                          desc="Architecture impact summaries for new PRs"
                          value={notifPrefs.pull_requests}
                          onChange={() => toggleNotif("pull_requests", "Pull requests")}
                        />
                        <NotificationToggle
                          label="Analysis complete"
                          desc="When a repo analysis finishes successfully"
                          value={notifPrefs.analysis_complete}
                          onChange={() => toggleNotif("analysis_complete", "Analysis complete")}
                        />
                        <NotificationToggle
                          label="Analysis failed"
                          desc="When a repo analysis encounters an error"
                          value={notifPrefs.analysis_failed}
                          onChange={() => toggleNotif("analysis_failed", "Analysis failed")}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <p className="text-sm text-on-surface-variant mt-6">Channels</p>
                      <div className="space-y-3 mt-3">
                        <NotificationToggle
                          label="In-app"
                          desc="Notifications appear in this panel"
                          value={notifPrefs.in_app}
                          onChange={() => toggleNotif("in_app", "In-app")}
                        />
                        <NotificationToggle
                          label="Email"
                          desc="Send notifications to your email"
                          value={notifPrefs.email}
                          onChange={() => toggleNotif("email", "Email")}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <p className="text-sm text-on-surface-variant mt-6">Toast Position</p>
                      <p className="text-xs text-on-surface-variant mt-1 mb-3">Choose where toast notifications appear on screen</p>
                      <div className="grid grid-cols-3 gap-2">
                        {(["top-left","top-center","top-right","bottom-left","bottom-center","bottom-right"] as const).map((pos) => (
                          <button
                            key={pos}
                            onClick={() => setToastPosition(pos)}
                            className="px-3 py-2 text-xs font-medium rounded-lg border transition-all cursor-pointer"
                            style={{
                              borderColor: toastPosition === pos ? "var(--primary)" : "var(--outline-variant)",
                              background: toastPosition === pos ? "color-mix(in srgb, var(--primary) 10%, transparent)" : "var(--surface-container-highest)",
                              color: toastPosition === pos ? "var(--primary)" : "var(--on-surface-variant)",
                            }}
                          >
                            {pos === "top-left" ? "Top Left" : pos === "top-center" ? "Top Center" : pos === "top-right" ? "Top Right" : pos === "bottom-left" ? "Bottom Left" : pos === "bottom-center" ? "Bottom Center" : "Bottom Right"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-6 p-4 rounded-xl border border-outline-variant" style={{ background: "color-mix(in srgb, var(--on-surface) 3%, transparent)" }}>
                      <p className="text-xs text-on-surface-variant">
                        Connect your GitHub account from the <strong className="text-on-surface">General</strong> tab to enable push and PR notifications.
                      </p>
                    </div>
                  </section>
                )}

                {settingsTab === "security" && (
                  <section className="space-y-6 max-w-2xl mx-auto">
                    <div className="flex items-center gap-3 pb-4 border-b border-outline-variant">
                      <Shield size={20} style={{ color: "var(--primary)" }} />
                      <div>
                        <h3 className="text-lg font-bold text-on-surface">Security</h3>
                        <p className="text-sm text-on-surface-variant">Manage your account security settings.</p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="p-4 rounded-xl border border-outline-variant">
                        <button
                          onClick={() => setIsPasswordOpen(!isPasswordOpen)}
                          className="w-full flex items-center justify-between"
                        >
                          <div className="text-left">
                            <p className="text-sm font-semibold text-on-surface">Password</p>
                            <p className="text-xs text-on-surface-variant mt-0.5">Change your account password</p>
                          </div>
                          <ChevronDown
                            size={18}
                            style={{ color: "var(--on-surface-variant)", transform: isPasswordOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}
                          />
                        </button>
                        {isPasswordOpen && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (passwordNew !== passwordConfirm) {
                                sileo.error({ title: "Passwords don't match", description: "Make sure both passwords are identical" });
                                return;
                              }
                              if (passwordNew.length < 6) {
                                sileo.error({ title: "Password too short", description: "Minimum 6 characters" });
                                return;
                              }
                              try {
                                const res = await fetch("/api/auth/me/password", {
                                  method: "PUT",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ old_password: passwordOld, new_password: passwordNew }),
                                });
                                const data = await res.json();
                                if (!res.ok) {
                                  sileo.error({ title: "Could not update password", description: data.detail || "Try again" });
                                  return;
                                }
                                sileo.success({ title: "Password changed", description: "Use your new password next time you sign in" });
                                setIsPasswordOpen(false);
                                setPasswordOld("");
                                setPasswordNew("");
                                setPasswordConfirm("");
                              } catch {
                                sileo.error({ title: "Something went wrong", description: "Please try again later" });
                              }
                            }}
                            className="space-y-3 mt-4 pt-4 border-t border-outline-variant"
                          >
                            <div>
                              <label className="block text-xs font-medium text-on-surface-variant mb-1.5">Current password</label>
                              <input
                                type="password"
                                value={passwordOld}
                                onChange={(e) => setPasswordOld(e.target.value)}
                                required
                                placeholder="Enter current password"
                                className="w-full bg-surface-container-highest border border-outline-variant rounded-lg px-3 py-2.5 text-sm text-on-surface placeholder-on-surface-variant/50 focus:outline-none focus:border-primary transition-colors"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-on-surface-variant mb-1.5">New password</label>
                              <div className="relative">
                                <input
                                  type={showPassword ? "text" : "password"}
                                  value={passwordNew}
                                  onChange={(e) => setPasswordNew(e.target.value)}
                                  required
                                  minLength={6}
                                  placeholder="Enter new password"
                                  className="w-full bg-surface-container-highest border border-outline-variant rounded-lg px-3 py-2.5 pr-10 text-sm text-on-surface placeholder-on-surface-variant/50 focus:outline-none focus:border-primary transition-colors"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPassword(!showPassword)}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                                >
                                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-on-surface-variant mb-1.5">Confirm new password</label>
                              <div className="relative">
                                <input
                                  type={showConfirm ? "text" : "password"}
                                  value={passwordConfirm}
                                  onChange={(e) => setPasswordConfirm(e.target.value)}
                                  required
                                  placeholder="Re-enter new password"
                                  className="w-full bg-surface-container-highest border border-outline-variant rounded-lg px-3 py-2.5 pr-10 text-sm text-on-surface placeholder-on-surface-variant/50 focus:outline-none focus:border-primary transition-colors"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowConfirm(!showConfirm)}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                                >
                                  {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                              </div>
                            </div>
                            <div className="flex justify-end gap-3 pt-1">
                              <button
                                type="button"
                                onClick={() => { setIsPasswordOpen(false); setPasswordOld(""); setPasswordNew(""); setPasswordConfirm(""); }}
                                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-high transition-colors font-medium text-xs"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="px-4 py-2 rounded-full bg-on-surface text-surface hover:opacity-90 transition-opacity font-medium text-xs"
                              >
                                Save
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                      <div className="p-4 rounded-xl border border-outline-variant">
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <p className="text-sm font-semibold text-on-surface">Sessions</p>
                            <p className="text-xs text-on-surface-variant mt-0.5">Manage active sessions</p>
                          </div>
                        </div>
                        {sessionsLoading ? (
                          <div className="flex items-center justify-center py-6">
                            <Loader2 size={18} className="animate-spin" style={{ color: "var(--on-surface-variant)" }} />
                          </div>
                        ) : sessions.length === 0 ? (
                          <p className="text-xs text-on-surface-variant text-center py-4">No active sessions found</p>
                        ) : (
                          <div className="space-y-2">
                            {sessions.map((s) => (
                              <div key={s.id} className="flex items-center justify-between p-3 rounded-lg bg-surface-container-highest">
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-medium text-on-surface truncate">
                                    {s.user_agent
                                      ? (() => {
                                          const ua = s.user_agent.toLowerCase();
                                          if (ua.includes("chrome")) return "Chrome";
                                          if (ua.includes("safari") && !ua.includes("chrome")) return "Safari";
                                          if (ua.includes("firefox")) return "Firefox";
                                          if (ua.includes("edge")) return "Edge";
                                          return s.user_agent.split("/")[0] || "Browser";
                                        })()
                                      : "Unknown browser"}
                                  </p>
                                  <p className="text-xs text-on-surface-variant mt-0.5">
                                    {s.ip_address || "Unknown IP"}
                                    {s.last_active_at && (
                                      <> &middot; Last active {new Date(s.last_active_at).toLocaleDateString()}</>
                                    )}
                                  </p>
                                </div>
                                <button
                                  onClick={async () => {
                                    try {
                                      const res = await fetch(`/api/auth/sessions/${s.id}`, { method: "DELETE" });
                                      if (res.ok) {
                                        setSessions((prev) => prev.filter((x) => x.id !== s.id));
                                        sileo.success({ title: "Session revoked" });
                                      } else {
                                        sileo.error({ title: "Could not revoke session" });
                                      }
                                    } catch {
                                      sileo.error({ title: "Could not revoke session" });
                                    }
                                  }}
                                  className="text-on-surface-variant hover:text-red-400 transition-colors shrink-0 ml-3"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </section>
                )}

                {settingsTab === "general" && (
                  <section className="space-y-6 max-w-2xl mx-auto">
                    <div className="flex items-center gap-3 pb-4 border-b border-outline-variant">
                      <Settings2 size={20} style={{ color: "var(--primary)" }} />
                      <div>
                        <h3 className="text-lg font-bold text-on-surface">General</h3>
                        <p className="text-sm text-on-surface-variant">Manage your GitHub connection and general preferences.</p>
                      </div>
                    </div>

                    {/* GitHub Account Linking */}
                    <div className="p-5 rounded-2xl border border-outline-variant"
                      style={{ background: "color-mix(in srgb, var(--on-surface) 3%, transparent)" }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex min-w-0 flex-[1_1_220px] items-start gap-3">
                          <GitBranch size={18} className="mt-0.5 shrink-0" style={{ color: "var(--primary)" }} />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-on-surface">Linked account</p>
                            <p className="text-xs text-on-surface-variant">
                              {user?.github_username
                                ? `Connected as @${user.github_username}`
                                : "Link your GitHub identity to connect repos"
                              }
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          {user?.github_username ? (
                            <button
                              onClick={async () => {
                                setUnlinkLoading(true);
                                try {
                                  await fetch("/api/auth/github/unlink", { method: "POST" });
                                  sileo.success({ title: "GitHub account unlinked", description: "You can link a different account anytime" });
                                  window.location.reload();
                                } finally {
                                  setUnlinkLoading(false);
                                }
                              }}
                              disabled={unlinkLoading}
                              className="px-4 py-2 text-xs font-bold rounded-xl border border-outline-variant text-on-surface-variant hover-surface transition-all"
                            >
                              {unlinkLoading ? "Unlinking..." : "Unlink"}
                            </button>
                          ) : (
                            <button
                              onClick={async () => {
                                setLinkLoading(true);
                                try {
                                  const res = await fetch(`/api/auth/github/url?return_url=${encodeURIComponent(window.location.pathname)}`);
                                  const data = await res.json();
                                  if (data.url) window.location.href = data.url;
                                } finally {
                                  setLinkLoading(false);
                                }
                              }}
                              disabled={linkLoading}
                              className="btn-brand inline-flex items-center gap-2 whitespace-nowrap px-4 py-2 text-xs font-bold rounded-xl"
                            >
                              {linkLoading ? "Redirecting..." : "Link GitHub account"}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* GitHub App Installation */}
                    <div className="p-5 rounded-2xl border border-outline-variant"
                      style={{ background: "color-mix(in srgb, var(--on-surface) 3%, transparent)" }}
                    >
                      <div className="flex items-start gap-3 mb-4">
                        <GitBranch size={18} className="mt-0.5 shrink-0" style={{ color: "var(--primary)" }} />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-on-surface">GitHub App</p>
                          <p className="text-xs text-on-surface-variant">Install the GitHub App on your repositories for auto-discovery and webhook events</p>
                        </div>
                      </div>

                      {githubLoading ? (
                        <div className="flex items-center justify-center py-6">
                          <Loader2 size={18} className="animate-spin" style={{ color: "var(--primary)" }} />
                        </div>
                      ) : githubConnected ? (
                        <div className="p-4 rounded-xl border border-outline-variant bg-surface-low flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-r from-[#3a57bb] to-[#007d73] flex items-center justify-center shrink-0">
                            <CheckCircle size={20} className="text-white" />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <Globe size={13} style={{ color: "#10b981" }} />
                              <p className="text-sm font-bold text-on-surface">Connected</p>
                            </div>
                            <p className="text-xs text-on-surface-variant mt-0.5">
                              Signed in as <strong>{githubLogin}</strong> &middot; {reposCount} repos
                            </p>
                          </div>
                        </div>
                      ) : (
                        <a
                          href="https://github.com/apps/repohawk/installations/new"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-brand inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl cursor-pointer"
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z"/></svg>
                          Install App
                        </a>
                      )}
                    </div>
                  </section>
                )}

              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {isProfileModalOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4"
          onClick={() => setIsProfileModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-surface-container border border-outline-variant rounded-2xl shadow-2xl overflow-hidden p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-xl font-bold text-on-surface mb-6">Edit profile</h2>
            
            <div className="flex justify-center mb-6">
              <div className="relative">
                <label className="cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = async (ev) => {
                        const dataUrl = ev.target?.result as string;
                        try {
                          await updateProfile({ avatar_url: dataUrl });
                          sileo.success({ title: "Avatar updated" });
                        } catch {
                          sileo.error({ title: "Could not upload avatar" });
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                  {user?.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt="Avatar"
                      className="w-24 h-24 rounded-full object-cover border-2 border-outline-variant"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-full bg-[#1db08b] flex items-center justify-center text-white text-4xl font-normal tracking-wide">
                      {(user?.name || user?.email || "?").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-surface-container-high border border-outline-variant flex items-center justify-center text-on-surface hover:bg-surface-highest transition-colors shadow-sm">
                    <Camera size={14} />
                  </div>
                </label>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-on-surface-variant mb-1.5">Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full bg-surface-container-highest border border-outline-variant rounded-lg px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-on-surface-variant mb-1.5">Email</label>
                <input
                  type="email"
                  value={user?.email || ""}
                  readOnly
                  className="w-full bg-surface-container-highest border border-outline-variant rounded-lg px-3 py-2.5 text-sm text-on-surface/50 cursor-not-allowed"
                />
              </div>
            </div>

            <p className="text-xs text-center text-on-surface-variant mt-6 mb-8">Your profile helps people recognize you in group chats.</p>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => setIsProfileModalOpen(false)}
                className="px-5 py-2.5 rounded-full border border-outline-variant text-on-surface hover:bg-surface-high transition-colors font-medium text-sm"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!displayName.trim()) return;
                  setSavingProfile(true);
                  try {
                    await updateProfile({ name: displayName.trim() });
                    sileo.success({ title: "Profile saved", description: "Changes are reflected across the app" });
                    setIsProfileModalOpen(false);
                  } catch {
                    sileo.error({ title: "Could not save profile", description: "Please try again" });
                  } finally {
                    setSavingProfile(false);
                  }
                }}
                disabled={savingProfile || !displayName.trim()}
                className="px-5 py-2.5 rounded-full bg-on-surface text-surface hover:opacity-90 transition-opacity font-medium text-sm disabled:opacity-50"
              >
                {savingProfile ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* README Generator Modal */}
      {isReadmeModalOpen && activeRepoId && (
        <ReadmeGeneratorModal
          repoId={activeRepoId}
          repoName={activeRepoId}
          onClose={() => setIsReadmeModalOpen(false)}
        />
      )}

      {/* Semantic Search Modal */}
      {isSearchModalOpen && activeRepoId && (
        <SearchModal
          repoId={activeRepoId}
          onClose={() => setIsSearchModalOpen(false)}
        />
      )}

    </>
  );
}

