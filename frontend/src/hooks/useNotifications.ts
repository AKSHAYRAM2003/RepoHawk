"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { sileo } from "sileo";

/** Sent when an analysis ends, so open pages can load the new result. */
export const ANALYSIS_ENDED = "repohawk-analysis-ended";

const POLL_MS = 10000;

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  is_read: boolean;
  created_at: string | null;
}

// Kept outside the hook: moving between menus must not announce or miss anything.
let known: Set<string> | null = null;

export function useNotifications() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const [notifsRes, countRes] = await Promise.all([
        fetch("/api/notifications?limit=20", { cache: "no-store" }),
        fetch("/api/notifications/unread-count", { cache: "no-store" }),
      ]);
      if (notifsRes.ok) {
        const data: Notification[] = await notifsRes.json();
        setNotifications(data);
        const before = known;
        known = new Set(data.map((n) => n.id));
        const fresh = before ? data.filter((n) => !before.has(n.id) && /^(analysis|chat)_/.test(n.type)) : [];
        for (const n of fresh) {
          const show = n.type === "analysis_failed" ? sileo.error : sileo.success;
          show({
            title: n.title,
            description: n.body ?? "",
            duration: 8000,
            button: n.link ? { title: "Open", onClick: () => router.push(n.link!) } : undefined,
          });
        }
        if (fresh.some((n) => n.type.startsWith("analysis_"))) window.dispatchEvent(new Event(ANALYSIS_ENDED));
      }
      if (countRes.ok) {
        const { count } = await countRes.json();
        setUnreadCount(count);
      }
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchNotifications();
    intervalRef.current = setInterval(fetchNotifications, POLL_MS);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [fetchNotifications]);

  const markAsRead = useCallback(async (id: string) => {
    try {
      await fetch(`/api/notifications/${id}/read`, { method: "PUT" });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {}
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      await fetch("/api/notifications/read-all", { method: "PUT" });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {}
  }, []);

  return { notifications, unreadCount, loading, fetchNotifications, markAsRead, markAllAsRead };
}
