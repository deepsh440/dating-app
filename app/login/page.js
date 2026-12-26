"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    setLoading(false);

    if (error) {
      setMessage("Error: " + error.message);
    } else {
      router.push("/browse");
    }
  }

  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center p-6">
      <div className="card flex w-full flex-col gap-5">
        <h1 className="section-title">Welcome back</h1>
        <p className="text-center text-sm" style={{ color: "var(--muted)" }}>
          Log in to see your matches and messages.
        </p>

        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          <input
            type="email"
            className="field"
            placeholder="Email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            className="field"
            placeholder="Password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button type="submit" disabled={loading} className="btn btn-primary">
            {loading ? "Logging in..." : "Log in"}
          </button>
        </form>

        <Link href="/forgot-password" className="text-center text-sm underline" style={{ color: "var(--muted)" }}>
          Forgot password?
        </Link>

        {message && <p className="text-center text-sm text-rose-600">{message}</p>}

        <p className="text-center text-sm" style={{ color: "var(--muted)" }}>
          New here?{" "}
          <Link href="/signup" className="underline">Create an account</Link>
        </p>
      </div>
    </main>
  );
}