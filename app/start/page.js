"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

const labels = [
  { title: "Tell us about you" },
  { title: "Add your photo" },
  { title: "Verify it's you" },
];

export default function StartPage() {
  const router = useRouter();
  const [done, setDone] = useState(null);
  const [next, setNext] = useState(null);

  useEffect(() => {
    check();
  }, []);

  async function check() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      router.replace("/login");
      return;
    }

    const { data: p } = await supabase
      .from("profiles")
      .select("gender, photo_path, verified")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (p && p.verified) {
      router.replace("/browse");
      return;
    }

    const steps = [!!(p && p.gender), !!(p && p.photo_path), !!(p && p.verified)];
    const target = steps[0] ? "/verify" : "/onboarding";
    setDone(steps);
    setNext(target);
    setTimeout(() => router.replace(target), 4000);
  }

  if (!done) {
    return <main className="p-8 text-center">Loading...</main>;
  }

  return (
    <main className="fade-in mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 p-6">
      <div className="card flex w-full flex-col items-center gap-4 text-center">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-full text-2xl font-bold text-white"
          style={{ background: "linear-gradient(90deg, var(--brand), var(--accent))" }}
        >
          ✓
        </div>
        <h1 className="brand-text text-3xl font-extrabold">Email verified</h1>
        <p style={{ color: "var(--muted)" }}>
          To browse, like, and chat, complete these three steps.
        </p>

        <ol className="flex w-full flex-col gap-3 text-left">
          {labels.map((l, i) => (
            <li key={l.title} className="flex items-center gap-3">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-bold text-white"
                style={{ background: done[i] ? "var(--accent)" : "var(--brand)" }}
              >
                {done[i] ? "✓" : i + 1}
              </span>
              <span className="font-semibold" style={{ color: "var(--ink)" }}>
                {l.title}
              </span>
            </li>
          ))}
        </ol>

        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Taking you to the next step...
        </p>
        {next && (
          <Link href={next} className="btn btn-primary btn-sm">
            Continue
          </Link>
        )}
      </div>
    </main>
  );
}