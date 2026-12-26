"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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

// Shrinks a photo to about 1000px and well under Didit's 2 MB limit.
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
  const [status, setStatus] = useState("loading");
  const [user, setUser] = useState(null);
  const [message, setMessage] = useState("");
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setStatus("noUser");
      return;
    }
    setUser(userData.user);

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

  async function uploadPhoto(e) {
    const picked = e.target.files[0];
    if (!picked) return;
    setBusy(true);
    setMessage("");

    try {
      const small = await shrinkImage(picked);
      const path = `${user.id}/${Date.now()}.jpg`;

      const { error: upErr } = await supabase.storage
        .from("profile-photos")
        .upload(path, small);
      if (upErr) throw new Error(upErr.message);

      const { error } = await supabase
        .from("profiles")
        .update({ photo_path: path })
        .eq("id", user.id);
      if (error) throw new Error(error.message);

      await load();
    } catch (err) {
      setMessage("Could not save your photo: " + err.message);
    }
    setBusy(false);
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
    window.open(data.url, "_blank");
  }

  async function checkResult() {
    setBusy(true);
    setMessage("");
    const auth = await authHeader();
    const response = await fetch("/api/verify/status", {
      method: "POST",
      headers: { Authorization: auth },
    });
    const data = await response.json();
    setBusy(false);

    if (data.verified) {
      setStatus("approved");
      return;
    }
    setMessage(data.message || `Result so far: ${data.status}. Finish the check, then try again.`);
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
          Choose a clear photo of your face. This is the photo your verification is compared against.
        </p>
        <input type="file" accept="image/*" onChange={uploadPhoto} disabled={busy} className="text-sm" />
        {busy && <p className="text-sm">Saving photo...</p>}
        {message && <p className="text-sm font-semibold text-rose-600">{message}</p>}
      </Shell>
    );
  }

  if (status === "approved") {
    return (
      <Shell title="You're verified ✓">
        <p>Your profile has a verified badge. You can browse, like, and chat.</p>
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
        Press Start. A secure page opens where you take a short selfie. When you finish, come back here and press Check my result.
      </p>

      <button onClick={startVerification} disabled={busy} className="btn btn-primary">
        {busy ? "Starting..." : "Start verification"}
      </button>

      {link && (
        <a href={link} target="_blank" rel="noreferrer" className="text-sm underline">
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