"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { loadActivity, getSeenAt, markSeen } from "../lib/activity";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";

// Presence: send "I'm here" only while the page is visible and the person is active.
const PING_EVERY_MS = 20000;
const IDLE_LIMIT_MS = 120000;

function Badge({ count }) {
  return (
    <span
      className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold text-white"
      style={{ background: "linear-gradient(90deg, var(--brand), var(--accent))" }}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

const ICON_CLASS =
  "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:scale-110 hover:bg-pink-50";

export default function Nav() {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState(false);
  const [myId, setMyId] = useState(null);
  const [unread, setUnread] = useState(0);
  const [bell, setBell] = useState(0);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setSignedIn(!!data.user);
      setMyId(data.user?.id ?? null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(!!session);
      setMyId(session?.user?.id ?? null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // Sends "I'm here" only when the page is visible and the person has been active recently.
  useEffect(() => {
    if (!myId) return;

    let lastActivity = Date.now();
    const bump = () => {
      lastActivity = Date.now();
    };
    const activityEvents = ["pointerdown", "keydown", "touchstart", "scroll"];
    activityEvents.forEach((e) => window.addEventListener(e, bump, { passive: true }));

    async function ping() {
      const visible = document.visibilityState === "visible";
      const active = Date.now() - lastActivity < IDLE_LIMIT_MS;
      if (!visible || !active) return;
      await supabase
        .from("profiles")
        .update({ last_seen: new Date().toISOString() })
        .eq("id", myId);
    }

    ping();
    const timer = setInterval(ping, PING_EVERY_MS);

    // Coming back to the tab counts as activity straight away.
    function onVisibility() {
      if (document.visibilityState === "visible") {
        bump();
        ping();
      }
    }
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(timer);
      activityEvents.forEach((e) => window.removeEventListener(e, bump));
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [myId]);

  useEffect(() => {
    if (!myId) {
      setUnread(0);
      setBell(0);
      return;
    }
    refresh(myId);
    const timer = setInterval(() => refresh(myId), 5000);
    return () => clearInterval(timer);
  }, [myId, pathname]);

  async function refresh(me) {
    // Opening the notifications page counts likes and matches as seen.
    if (pathname === "/notifications") markSeen();

    const { count: unreadCount } = await supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("to_id", me)
      .is("read_at", null);
    setUnread(unreadCount || 0);

    // Contact requests waiting for an answer stay counted until they're answered.
    const { count: pendingCount } = await supabase
      .from("contact_requests")
      .select("requester_id", { count: "exact", head: true })
      .eq("target_id", me)
      .eq("status", "pending");

    let activity = 0;
    try {
      const items = await loadActivity(me);
      const seen = getSeenAt();
      activity = items.filter((i) => new Date(i.at).getTime() > seen).length;
    } catch {
      activity = 0;
    }

    setBell(activity + (pendingCount || 0));
  }

  async function logout() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <nav className="nav-bar">
      <Logo />

      {signedIn ? (
        <section className="flex shrink-0 items-center gap-1">
          <ThemeToggle />

          <Link
            href="/chat"
            aria-label="Messages"
            className={ICON_CLASS}
            style={{ color: "var(--brand-dark)" }}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
              <path d="M12 3C6.5 3 2 6.9 2 11.7c0 2.6 1.3 4.9 3.4 6.5V22l3.1-1.7c1 .3 2.1.4 3.5.4 5.5 0 10-3.9 10-8.7S17.5 3 12 3z" />
            </svg>
            {unread > 0 && <Badge count={unread} />}
          </Link>

          <Link
            href="/notifications"
            aria-label="Notifications"
            className={ICON_CLASS}
            style={{ color: "var(--brand-dark)" }}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
              <path d="M12 22a2.5 2.5 0 0 0 2.5-2.5h-5A2.5 2.5 0 0 0 12 22zm7-6.5V10a7 7 0 0 0-5.5-6.84V2.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 10v5.5L3 17.5V19h18v-1.5l-2-2z" />
            </svg>
            {bell > 0 && <Badge count={bell} />}
          </Link>

          <button onClick={logout} className="btn btn-ghost btn-sm ml-1 shrink-0">
            Log out
          </button>
        </section>
      ) : (
        <section className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <Link href="/login" className="btn btn-ghost btn-sm">
            Log in
          </Link>
          <Link href="/signup" className="btn btn-primary btn-sm">
            Sign up
          </Link>
        </section>
      )}
    </nav>
  );
}