"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function StartPage() {
  const router = useRouter();
  const [status, setStatus] = useState("loading");
  const [steps, setSteps] = useState([]);

  useEffect(() => {
    check();
  }, []);

  async function check() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setStatus("guest");
      return;
    }

    const { data: p } = await supabase
      .from("profiles")
      .select("gender, photo_path, verified")
      .eq("id", userData.user.id)
      .maybeSingle();

    const done1 = !!(p && p.gender);
    const done2 = !!(p && p.photo_path);
    const done3 = !!(p && p.verified);

    if (done1 && done2 && done3) {
      router.replace("/browse");
      return;
    }

    setSteps([
      {
        title: "Complete your profile",
        text: "Tell us about you, your music, movies, languages, food, and interests.",
        href: "/onboarding",
        done: done1,
      },
      {
        title: "Add a profile photo",
        text: "A clear photo of your face. This is the photo your live check is compared against.",
        href: "/profile",
        done: done2,
      },
      {
        title: "Verify it's you",
        text: "Look at the camera and blink once. Your face is checked against your photo.",
        href: "/verify",
        done: done3,
      },
    ]);
    setStatus("ready");
  }

  if (status === "loading") {
    return <main className="p-8 text-center">Loading...</main>;
  }

  if (status === "guest") {
    return (
      <main className="card fade-in mx-auto mt-16 flex max-w-sm flex-col items-center gap-4 text-center">
        <p>Sign up or log in to get started.</p>
        <div className="flex gap-3">
          <Link href="/signup" className="btn btn-primary btn-sm">Sign up</Link>
          <Link href="/login" className="btn btn-ghost btn-sm">Log in</Link>
        </div>
      </main>
    );
  }

  const completed = steps.filter((s) => s.done).length;
  const nextIndex = steps.findIndex((s) => !s.done);

  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-md flex-col gap-6 p-6">
      <div className="card flex flex-col gap-3 text-center">
        <h1 className="brand-text text-3xl font-extrabold">Let's get you started</h1>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Finish these three steps to browse, like, and chat. Every profile here is a verified real person.
        </p>
        <div className="h-2 w-full overflow-hidden rounded-full bg-pink-50">
          <div
            className="h-2 rounded-full transition-all duration-500"
            style={{
              width: `${(completed / 3) * 100}%`,
              background: "linear-gradient(90deg, var(--brand), var(--accent))",
            }}
          />
        </div>
        <p className="text-sm font-semibold">{completed} of 3 done</p>
      </div>

      {steps.map((s, i) => (
        <div key={s.title} className="card flex items-start gap-4">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold text-white"
            style={{
              background: s.done
                ? "var(--accent)"
                : i === nextIndex
                ? "var(--brand)"
                : "#d6c7e0",
            }}
          >
            {s.done ? "✓" : i + 1}
          </div>
          <div className="flex flex-1 flex-col gap-2">
            <p className="font-bold">{s.title}</p>
            <p className="text-sm" style={{ color: "var(--muted)" }}>{s.text}</p>
            {s.done && (
              <span className="text-sm font-semibold" style={{ color: "var(--accent)" }}>Done</span>
            )}
            {i === nextIndex && (
              <Link href={s.href} className="btn btn-primary btn-sm self-start">
                Start this step
              </Link>
            )}
          </div>
        </div>
      ))}
    </main>
  );
}