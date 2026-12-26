"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import ChatDrawer from "./ChatDrawer";
import Logo from "./Logo";

const links = [
  { label: "Browse", href: "/browse" },
  { label: "Matches", href: "/matches" },
  { label: "Profile", href: "/profile" },
  { label: "Verify", href: "/verify" },
];

export default function Nav() {
  const [signedIn, setSignedIn] = useState(false);
  const [myId, setMyId] = useState(null);
  const [unread, setUnread] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);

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

  useEffect(() => {
    if (!myId) {
      setUnread(0);
      return;
    }
    loadUnread(myId);
    const timer = setInterval(() => loadUnread(myId), 5000);
    return () => clearInterval(timer);
  }, [myId]);

  async function loadUnread(me) {
    const { count } = await supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("to_id", me)
      .is("read_at", null);
    setUnread(count || 0);
  }

  async function logout() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <>
      <nav className="nav-bar">
        <Logo />

        {signedIn ? (
          <section className="flex items-center gap-1">
            {/* Page links show only on laptops. Phones use the bottom bar. */}
            <div className="hidden md:flex md:flex-wrap md:items-center md:gap-1">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="nav-link">
                  {l.label}
                </Link>
              ))}
            </div>

            <button
              onClick={() => setChatOpen(true)}
              aria-label="Messages"
              className="relative ml-1 flex h-10 w-10 items-center justify-center rounded-full transition hover:scale-110 hover:bg-pink-50"
              style={{ color: "var(--brand-dark)" }}
            >
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
                <path d="M12 3C6.5 3 2 6.9 2 11.7c0 2.6 1.3 4.9 3.4 6.5V22l3.1-1.7c1 .3 2.1.4 3.5.4 5.5 0 10-3.9 10-8.7S17.5 3 12 3z" />
              </svg>
              {unread > 0 && (
                <span
                  className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold text-white"
                  style={{ background: "linear-gradient(90deg, var(--brand), var(--accent))" }}
                >
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </button>

            <button onClick={logout} className="btn btn-ghost btn-sm ml-2">
              Log out
            </button>
          </section>
        ) : (
          <section className="flex items-center gap-2">
            <Link href="/login" className="btn btn-ghost btn-sm">
              Log in
            </Link>
            <Link href="/signup" className="btn btn-primary btn-sm">
              Sign up
            </Link>
          </section>
        )}
      </nav>

      {signedIn && (
        <ChatDrawer
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          myId={myId}
          onChange={() => myId && loadUnread(myId)}
        />
      )}
    </>
  );
}