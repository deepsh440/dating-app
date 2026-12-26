"use client";

import { useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setMessage("");

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    setBusy(false);
    if (error) {
      setMessage("Error: " + error.message);
      return;
    }
    setSent(true);
  }

  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center p-6">
      <div className="card flex w-full flex-col gap-5">
        <h1 className="section-title">Forgot password</h1>

        {sent ? (
          <>
            <p className="text-center" style={{ color: "var(--ink)" }}>
              If an account exists for that email, we've sent a reset link. Check your inbox and spam folder.
            </p>
            <Link href="/login" className="btn btn-primary">Back to log in</Link>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <p className="text-center text-sm" style={{ color: "var(--muted)" }}>
              Enter the email you signed up with. We'll send you a link to set a new password.
            </p>
            <input
              type="email"
              className="field"
              placeholder="Email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button type="submit" disabled={busy} className="btn btn-primary">
              {busy ? "Sending..." : "Send reset link"}
            </button>
            <Link href="/login" className="text-center text-sm underline" style={{ color: "var(--muted)" }}>
              Back to log in
            </Link>
          </form>
        )}

        {message && <p className="text-center text-sm text-rose-600">{message}</p>}
      </div>
    </main>
  );
}