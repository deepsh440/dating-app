"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

function Shell({ title, children }) {
  return (
    <main className="fade-in mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 p-6">
      <div className="card flex w-full flex-col items-center gap-5 text-center">
        <h1 className="brand-text text-3xl font-extrabold">{title}</h1>
        {children}
      </div>
    </main>
  );
}

// Shrinks any photo to about 1000px, so it's always under Didit's size limit.
async function shrinkImage(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

async function authHeader() {
  const { data } = await supabase.auth.getSession();
  return data.session ? `Bearer ${data.session.access_token}` : null;
}

export default function VerifyPage() {
  const router = useRouter();
  const fileRef = useRef(null);
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);
  const [justVerified, setJustVerified] = useState(false);
  const [chosenName, setChosenName] = useState("");

  useEffect(() => {
    load();
  }, []);

  // When the page is ready, check the result straight away, because
  // Didit sends the user back here after the selfie check.
  useEffect(() => {
    if (status === "ready") checkQuietly();
  }, [status]);

  // While the page is open, keep checking every 4 seconds.
  useEffect(() => {
    if (status !== "ready") return;
    const timer = setInterval(checkQuietly, 4000);
    return () => clearInterval(timer);
  }, [status]);

  // After verification, take the user into the app.
  useEffect(() => {
    if (!justVerified) return;
    const timer = setTimeout(() => router.replace("/browse"), 3000);
    return () => clearTimeout(timer);
  }, [justVerified, router]);

  async function load() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setStatus("noUser");
      return;
    }

    const { data: p } = await supabase
      .from("profiles")
      .select("gender, photo_path, verified")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (!p || !p.gender) {
      setStatus("notComplete");
      return;
    }
    if (p.verified) {
      setStatus("approved");
      return;
    }
    if (!p.photo_path) {
      setStatus("needsPhoto");
      return;
    }
    setStatus("ready");
  }

  function markVerified() {
    setStatus("approved");
    setJustVerified(true);
    setMessage("");
  }

  async function checkQuietly() {
    const auth = await authHeader();
    if (!auth) return false;
    const response = await fetch("/api/verify/status", {
      method: "POST",
      headers: { Authorization: auth },
    });
    const data = await response.json().catch(() => ({}));
    if (data.verified) {
      markVerified();
      return true;
    }
    return false;
  }

  async function uploadPhoto(e) {
    const picked = e.target.files[0];
    if (!picked) return;
    setBusy(true);
    setMessage("");

    try {
      const small = await shrinkImage(picked);
      const { data: userData } = await supabase.auth.getUser();
      const path = `${userData.user.id}/${Date.now()}.jpg`;

      const { error: upErr } = await supabase.storage
        .from("profile-photos")
        .upload(path, small);
      if (upErr) throw new Error(upErr.message);

      const { error } = await supabase
        .from("profiles")
        .update({ photo_path: path })
        .eq("id", userData.user.id);
      if (error) throw new Error(error.message);

      await load();
    } catch (err) {
      setMessage("Could not save your photo: " + err.message);
    }
    setBusy(false);
    setChosenName("");
    e.target.value = "";
  }

  async function startVerification() {
    setBusy(true);
    setMessage("");
    const auth = await authHeader();
    const response = await fetch("/api/verify/start", {
      method: "POST",
      headers: { Authorization: auth },
    });
    const data = await response.json();
    setBusy(false);

    if (!response.ok || !data.url) {
      setMessage(data.error || "Could not start verification.");
      return;
    }
    setLink(data.url);
    window.location.href = data.url;
  }

  async function checkResult() {
    setBusy(true);
    setMessage("");
    const found = await checkQuietly();
    setBusy(false);
    if (!found) {
      setMessage("Not finished yet. Complete the check, then press Check my result again.");
    }
  }

  if (status === "loading") {
    return <Shell title="Verify it's you"><p>Loading...</p></Shell>;
  }

  if (status === "noUser") {
    return (
      <Shell title="Verify it's you">
        <p>You need to sign up first.</p>
        <Link href="/signup" className="btn btn-primary">Go to signup</Link>
      </Shell>
    );
  }

  if (status === "notComplete") {
    return (
      <Shell title="Finish your profile">
        <p>Complete your profile first. Then you'll verify it here.</p>
        <Link href="/onboarding" className="btn btn-primary">Complete profile</Link>
      </Shell>
    );
  }

  if (status === "needsPhoto") {
    return (
      <Shell title="Add your photo">
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Choose a clear photo of your face. Any size works, because it's shrunk automatically.
        </p>

        <input
          ref={fileRef}
          id="photo-input"
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            setChosenName(e.target.files[0]?.name || "");
            uploadPhoto(e);
          }}
        />

        <label
          htmlFor="photo-input"
          className="flex w-full cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-6 transition hover:scale-[1.01]"
          style={{ borderColor: "var(--brand)", background: "#fff0f3" }}
        >
          <span
            className="flex h-14 w-14 items-center justify-center rounded-full text-white"
            style={{ background: "linear-gradient(90deg, var(--brand), var(--accent))" }}
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <circle cx="9" cy="10" r="2" />
              <path d="M21 16l-5-5-8 8" />
            </svg>
          </span>

          <span className="text-base font-bold" style={{ color: "var(--ink)" }}>
            {busy ? "Uploading your photo..." : "Tap to choose a photo"}
          </span>

          <span className="text-xs" style={{ color: "var(--muted)" }}>
            {chosenName ? `Selected: ${chosenName}` : "JPG or PNG, from your gallery or camera"}
          </span>
        </label>

        {message && <p className="text-sm font-semibold text-rose-600">{message}</p>}
      </Shell>
    );
  }

  if (status === "approved") {
    return (
      <Shell title="You're verified ✓">
        <p>
          {justVerified
            ? "Your profile is verified successfully. Taking you into the app..."
            : "Your profile has a verified badge. You can browse, like, and chat."}
        </p>
        <Link href="/browse" className="btn btn-primary">Start browsing</Link>
      </Shell>
    );
  }

  return (
    <Shell title="Verify it's you">
      <div className="w-full rounded-2xl bg-pink-50 p-3 text-sm" style={{ color: "var(--ink)" }}>
        <strong>Test mode.</strong> The selfie check runs in a test environment, so no real face check is done yet.
      </div>

      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Press Start. The selfie page opens on this same tab. When you finish, it sends you back here, and the app takes you into Browse.
      </p>

      <button onClick={startVerification} disabled={busy} className="btn btn-primary">
        {busy ? "Starting..." : "Start verification"}
      </button>

      {link && (
        <a href={link} className="text-sm underline">
          Open the verification page again
        </a>
      )}

      <button onClick={checkResult} disabled={busy} className="btn btn-ghost">
        Check my result
      </button>

      {message && (
        <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
          {message}
        </p>
      )}
    </Shell>
  );
}