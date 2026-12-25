"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export default function Home() {
  const [signedIn, setSignedIn] = useState(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setSignedIn(!!data.user));
  }, []);

  if (signedIn === null) {
    return <main className="p-8">Loading...</main>;
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-3xl font-semibold">Deepanshu's Dating App</h1>
      <p className="max-w-md">
        Verified profiles, mutual matches, and chat. Every profile passes a live face check.
      </p>
      {signedIn ? (
        <div className="flex gap-4">
          <Link href="/browse" className="rounded bg-black px-6 py-2 text-white">
            Start browsing
          </Link>
          <Link href="/matches" className="rounded border px-6 py-2">
            Your matches
          </Link>
        </div>
      ) : (
        <div className="flex gap-4">
          <Link href="/signup" className="rounded bg-black px-6 py-2 text-white">
            Sign up
          </Link>
          <Link href="/login" className="rounded border px-6 py-2">
            Log in
          </Link>
        </div>
      )}
    </main>
  );
}