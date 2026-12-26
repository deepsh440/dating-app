"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // The reset link signs the user in briefly. Wait for that session.
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage("");

    if (password.length < 6) {
      setMessage("Use at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setMessage("The two passwords don't match.");
      return;
    }

    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);

    if (error) {
      setMessage("Error: " + error.message);
      return;
    }
    setDone(true);
    setTimeout(() => router.replace("/login"), 2500);
  }

  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center p-6">
      <div className="card flex w-full flex-col gap-5">
        <h1 className="section-title">Set a new password</h1>

        {done ? (
          <p className="text-center" style={{ color: "var(--ink)" }}>
            Your password was changed. Taking you to log in...
          </p>
        ) : !ready ? (
          <>
            <p className="text-center text-sm" style={{ color: "var(--muted)" }}>
              This link has expired or was already used. Request a new one.
            </p>
            <Link href="/forgot-password" className="btn btn-primary">Request a new link</Link>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <input
              type="password"
              className="field"
              placeholder="New password (at least 6 characters)"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <input
              type="password"
              className="field"
              placeholder="Confirm new password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            <button type="submit" disabled={busy} className="btn btn-primary">
              {busy ? "Saving..." : "Save new password"}
            </button>
          </form>
        )}

        {message && <p className="text-center text-sm text-rose-600">{message}</p>}
      </div>
    </main>
  );
}