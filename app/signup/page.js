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

    setMessage("Check your email and click the confirmation link. You'll then be guided to complete your profile.");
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