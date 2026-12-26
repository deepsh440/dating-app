"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

export default function Home() {
  const router = useRouter();
  const [state, setState] = useState("loading");

  useEffect(() => {
    async function check() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setState("guest");
        return;
      }

      const { data: p } = await supabase
        .from("profiles")
        .select("gender, photo_path, verified")
        .eq("id", userData.user.id)
        .maybeSingle();

      // Anyone who hasn't finished setup goes straight to the welcome steps.
      if (!p || !p.gender || !p.photo_path || !p.verified) {
        router.replace("/welcome");
        return;
      }
      setState("ready");
    }
    check();
  }, [router]);

  if (state === "loading") {
    return <main className="p-8 text-center">Loading...</main>;
  }

  return (
    <main className="fade-in flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="brand-text text-4xl font-extrabold">Deepanshu's Dating App</h1>
      <p className="max-w-md" style={{ color: "var(--muted)" }}>
        Verified profiles, mutual matches, and chat. Every profile passes a live face check.
      </p>
      {state === "ready" ? (
        <div className="flex gap-4">
          <Link href="/browse" className="btn btn-primary">Start browsing</Link>
          <Link href="/matches" className="btn btn-ghost">Your matches</Link>
        </div>
      ) : (
        <div className="flex gap-4">
          <Link href="/signup" className="btn btn-primary">Sign up</Link>
          <Link href="/login" className="btn btn-ghost">Log in</Link>
        </div>
      )}
    </main>
  );
}