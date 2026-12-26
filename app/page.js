"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

const STACK = [
  { src: "/demo/1_demo.jpeg", name: "Ananya", age: 24, x: "-18%", rot: "-7deg", z: 1 },
  { src: "/demo/2_Demo.jpeg", name: "Rohan", age: 26, x: "18%", rot: "7deg", z: 1 },
  { src: "/demo/3_Demo.jpeg", name: "Meera", age: 24, x: "0%", rot: "0deg", z: 2 },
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

      // Anyone who hasn't finished setup goes to the steps.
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
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5">
        <Link href="/" className="brand-text text-2xl font-extrabold">Dating App</Link>
        <nav className="hidden items-center gap-6 md:flex" style={{ color: "var(--muted)" }}>
          <a href="#how" className="font-semibold">How it works</a>
          <a href="#features" className="font-semibold">Features</a>
        </nav>
        <div className="flex items-center gap-2">
          {member ? (
            <Link href="/browse" className="btn btn-primary btn-sm">Start browsing</Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost btn-sm">Log in</Link>
              <Link href="/signup" className="btn btn-primary btn-sm">Sign up</Link>
            </>
          )}
        </div>
      </header>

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

        <div className="relative mx-auto h-[440px] w-full max-w-sm">
          {STACK.map((c) => (
            <div
              key={c.name}
              className="absolute left-1/2 top-0 w-[70%] -translate-x-1/2 overflow-hidden rounded-3xl bg-white shadow-2xl transition hover:scale-105"
              style={{
                transform: `translateX(calc(-50% + ${c.x})) rotate(${c.rot})`,
                zIndex: c.z,
              }}
            >
              <img src={c.src} alt={c.name} className="aspect-[3/4] w-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 text-left text-white">
                <p className="text-lg font-bold">{c.name}, {c.age}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-6 py-14">
        <h2 className="mb-8 text-center text-3xl font-extrabold" style={{ color: "var(--ink)" }}>How it works</h2>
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
        <h2 className="mb-8 text-center text-3xl font-extrabold" style={{ color: "var(--ink)" }}>Why this app</h2>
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
        <div
          className="flex flex-col items-center gap-5 rounded-3xl p-10 text-center text-white"
          style={{ background: "linear-gradient(90deg, var(--brand), var(--accent))" }}
        >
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