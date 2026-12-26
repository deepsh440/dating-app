"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

const STACK = [
  { src: "/demo/1_demo.jpeg", name: "Ananya", age: 24, x: -70, rot: -6, z: 1 },
  { src: "/demo/2_Demo.jpeg", name: "Rohan", age: 26, x: 70, rot: 6, z: 1 },
  { src: "/demo/3_Demo.jpeg", name: "Meera", age: 24, x: 0, rot: 0, z: 2 },
];

const STEPS = [
  { title: "Create your profile", text: "Pick your music, movies, languages and interests. Your match score is built from these." },
  { title: "Verify it's you", text: "A short selfie check compares your face with your profile photo, so every profile is a real person." },
  { title: "Match and chat", text: "When you both like each other, you can chat. No match, no messages." },
];

const FEATURES = [
  { title: "Real people only", text: "Every profile passes a live selfie check before it can be seen." },
  { title: "Match score you can explain", text: "See exactly which singers, genres and interests you share." },
  { title: "Chat only after a match", text: "Contact details and links are blocked in chat to keep things safe." },
  { title: "Block and report", text: "Block someone, tell us why, and profiles with repeated reports are hidden." },
  { title: "Free, no paywall", text: "Every feature is free. Nothing is locked behind a subscription." },
  { title: "Your data, your choice", text: "Pause your profile or delete your account whenever you want." },
];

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

      if (!p || !p.gender || !p.photo_path || !p.verified) {
        router.replace("/welcome");
        return;
      }
      setState("member");
    }
    check();
  }, [router]);

  if (state === "loading") {
    return <main className="p-8 text-center">Loading...</main>;
  }

  const member = state === "member";

  return (
    <main className="fade-in min-h-screen">
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-10 md:grid-cols-2 md:py-16">
        <div className="flex flex-col gap-6 text-center md:text-left">
          <h1 className="text-4xl font-extrabold leading-tight md:text-6xl" style={{ color: "var(--ink)" }}>
            Dating with{" "}
            <span className="brand-text">real people</span>
            {" "}and real matches.
          </h1>
          <p className="text-lg" style={{ color: "var(--muted)" }}>
            Verified profiles, a match score you can understand, and chat that opens only when you both like each other.
          </p>
          <div className="flex flex-wrap justify-center gap-3 md:justify-start">
            {member ? (
              <Link href="/browse" className="btn btn-primary">Start browsing</Link>
            ) : (
              <>
                <Link href="/signup" className="btn btn-primary">Create your profile</Link>
                <Link href="/login" className="btn btn-ghost">Log in</Link>
              </>
            )}
          </div>
        </div>

        <div className="relative mx-auto h-[420px] w-full max-w-[320px]">
          {STACK.map((c) => (
            <div
              key={c.name}
              className="photo-card absolute left-1/2 top-2 w-[200px] transition hover:scale-105"
              style={{
                transform: `translateX(-50%) translateX(${c.x}px) rotate(${c.rot}deg)`,
                zIndex: c.z,
              }}
            >
              <img src={c.src} alt={c.name} className="aspect-[3/4] w-full object-cover" />
              <div className="photo-caption">
                <p className="text-lg font-bold">{c.name}, {c.age}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-6 py-14">
        <h2 className="section-title">How it works</h2>
        <div className="grid gap-5 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <div key={s.title} className="card flex flex-col gap-3">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full font-bold text-white"
                style={{ background: "linear-gradient(90deg, var(--brand), var(--accent))" }}
              >
                {i + 1}
              </span>
              <h3 className="text-xl font-bold" style={{ color: "var(--ink)" }}>{s.title}</h3>
              <p style={{ color: "var(--muted)" }}>{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-6 py-14">
        <h2 className="section-title">Why this app</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="card flex flex-col gap-2">
              <h3 className="text-lg font-bold" style={{ color: "var(--ink)" }}>{f.title}</h3>
              <p style={{ color: "var(--muted)" }}>{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-14">
        <div className="cta-banner flex flex-col items-center gap-5">
          <h2 className="text-3xl font-extrabold">Ready to meet someone real?</h2>
          {member ? (
            <Link href="/browse" className="btn" style={{ background: "#fff", color: "var(--brand-dark)" }}>
              Start browsing
            </Link>
          ) : (
            <Link href="/signup" className="btn" style={{ background: "#fff", color: "var(--brand-dark)" }}>
              Sign up free
            </Link>
          )}
        </div>
      </section>

      <footer className="mx-auto max-w-6xl px-6 py-8 text-center text-sm" style={{ color: "var(--muted)" }}>
        Deepanshu's Dating App. Demo profiles are AI-generated portraits.
      </footer>
    </main>
  );
}