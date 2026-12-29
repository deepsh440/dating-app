"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [message, setMessage] = useState("");
  const [checkEmail, setCheckEmail] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSignup(e) {
    e.preventDefault();

    if (!agreed) {
      setMessage("Please accept the terms and privacy notice to continue.");
      return;
    }

    setLoading(true);
    setMessage("");

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/start`,
        data: {
          consent_at: new Date().toISOString(),
          consent_version: "v1",
        },
      },
    });

    setLoading(false);

    if (error) {
      setMessage("Error: " + error.message);
      return;
    }

    if (data.session) {
      router.push("/start");
      return;
    }

    setCheckEmail(true);
  }

  if (checkEmail) {
    return (
      <main className="fade-in mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center p-6">
        <div className="card flex w-full flex-col items-center gap-5 text-center">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-full text-3xl"
            style={{ background: "linear-gradient(90deg, var(--brand), var(--accent))" }}
            aria-hidden="true"
          >
            ✉️
          </div>

          <h1 className="section-title">Check your email</h1>

          <div
            className="w-full rounded-2xl border-2 p-4 text-left"
            style={{ borderColor: "var(--brand)", background: "#fff0f3" }}
          >
            <p className="font-bold" style={{ color: "var(--ink)" }}>
              Action needed: open the email we sent to
            </p>
            <p className="mt-1 break-all font-semibold" style={{ color: "var(--brand-dark)" }}>
              {email}
            </p>
            <p className="mt-3 text-sm" style={{ color: "var(--ink)" }}>
              Tap the confirmation link in it. Then you'll be taken to set up your profile.
            </p>
          </div>

          <p className="text-xs" style={{ color: "var(--muted)" }}>
            Can't see it? Check your spam or promotions folder.
          </p>

          <Link href="/login" className="btn btn-ghost btn-sm">
            Go to log in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center p-6">
      <div className="card flex w-full flex-col gap-5">
        <h1 className="section-title">Create your account</h1>

        <form onSubmit={handleSignup} className="flex flex-col gap-4">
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
            placeholder="Password (at least 6 characters)"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <label className="flex items-start gap-3 text-sm" style={{ color: "var(--ink)" }}>
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-1 h-4 w-4"
            />
            <span>
              I'm 18 or older and I agree to the{" "}
              <Link href="/terms" target="_blank" className="underline">
                terms and privacy notice
              </Link>
              . I understand my profile photo and selfie check are used to keep profiles real, and my messages are used to run chat and keep the app safe.
            </span>
          </label>

          <button type="submit" disabled={loading} className="btn btn-primary">
            {loading ? "Creating account..." : "Sign up"}
          </button>
        </form>

        {message && (
          <p className="text-center text-sm" style={{ color: "var(--ink)" }}>
            {message}
          </p>
        )}

        <p className="text-center text-sm" style={{ color: "var(--muted)" }}>
          Already have an account?{" "}
          <Link href="/login" className="underline">Log in</Link>
        </p>
      </div>
    </main>
  );
}