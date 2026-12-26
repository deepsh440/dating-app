"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { getPhotoUrl } from "../../lib/photos";
import { GENDERS, LOOKING_FOR, INTENTS, FOOD } from "../../lib/options";
import PromptsCard from "../../components/PromptsCard";

function labelOf(list, value) {
  return list.find((i) => i.value === value)?.label || value;
}

function nameLine(p) {
  return `${p.name}, ${p.age}${p.profession ? ` (${p.profession})` : ""}`;
}

function Row({ label, value }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-4 text-sm">
      <span style={{ color: "var(--muted)" }}>{label}</span>
      <span className="font-semibold text-right">{value}</span>
    </div>
  );
}

function Chips({ label, items }) {
  if (!items || items.length === 0) return null;
  return (
    <div>
      <p className="mb-2 text-sm" style={{ color: "var(--muted)" }}>{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <span key={item} className="tag">{item}</span>
        ))}
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const fileRef = useRef(null);
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const [profile, setProfile] = useState(null);
  const [photoUrl, setPhotoUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [savedContact, setSavedContact] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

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

    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (!data || !data.gender) {
      setProfile(data);
      setStatus("incomplete");
      return;
    }

    const { data: c } = await supabase
      .from("contact_details")
      .select("share_contact")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    setContact(c?.share_contact || "");
    setSavedContact(!!c?.share_contact);
    setProfile(data);
    setPhotoUrl(await getPhotoUrl(data.photo_path));
    setStatus("ready");
  }

  async function handlePhoto(e) {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    setMessage("");

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${user.id}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from("profile-photos")
      .upload(path, file);

    if (uploadError) {
      setUploading(false);
      setMessage("Upload error: " + uploadError.message);
      e.target.value = "";
      return;
    }

    const { data: updated, error: dbError } = await supabase
      .from("profiles")
      .update({ photo_path: path })
      .eq("id", user.id)
      .select();

    if (dbError) {
      setMessage("Error: " + dbError.message);
    } else if (!updated || updated.length === 0) {
      setMessage("Complete your profile first, then add a photo.");
    } else {
      setProfile((prev) => ({ ...prev, photo_path: path }));
      setPhotoUrl(await getPhotoUrl(path));
      setMessage("Photo updated.");
    }

    setUploading(false);
    e.target.value = "";
  }

  async function saveContact(e) {
    e.preventDefault();
    setMessage("");
    const value = contact.trim();

    if (!value) {
      await supabase.from("contact_details").delete().eq("user_id", user.id);
      setSavedContact(false);
      setMessage("Your contact was removed.");
      return;
    }

    const { error } = await supabase
      .from("contact_details")
      .upsert({ user_id: user.id, share_contact: value, updated_at: new Date().toISOString() });

    if (error) {
      setMessage("Error: " + error.message);
      return;
    }
    setSavedContact(true);
    setMessage("Contact saved. It's shared only after you both accept in chat.");
  }

  async function togglePause() {
    setMessage("");
    const next = !profile.paused;

    const { error } = await supabase
      .from("profiles")
      .update({ paused: next })
      .eq("id", user.id);

    if (error) {
      setMessage("Error: " + error.message);
      return;
    }
    setProfile((prev) => ({ ...prev, paused: next }));
    setMessage(
      next
        ? "Your profile is paused. Others can't see it until you turn it back on."
        : "Your profile is visible again."
    );
  }

  async function deleteAccount() {
    if (confirmText !== "DELETE") {
      setMessage("Type DELETE in the box to confirm.");
      return;
    }
    setDeleting(true);
    setMessage("");

    const { data: files } = await supabase.storage
      .from("profile-photos")
      .list(user.id, { limit: 100 });

    if (files && files.length > 0) {
      await supabase.storage
        .from("profile-photos")
        .remove(files.map((f) => `${user.id}/${f.name}`));
    }

    const { error } = await supabase.rpc("delete_my_account");

    if (error) {
      setDeleting(false);
      setMessage("Error: " + error.message);
      return;
    }

    await supabase.auth.signOut();
    router.push("/");
  }

  if (status === "loading") {
    return <main className="p-8 text-center">Loading...</main>;
  }

  if (status === "noUser") {
    return (
      <main className="card fade-in mx-auto mt-16 flex max-w-sm flex-col items-center gap-4 text-center">
        <p>You need to sign up first.</p>
        <Link href="/signup" className="btn btn-primary">Go to signup</Link>
      </main>
    );
  }

  if (status === "incomplete") {
    return (
      <main className="card fade-in mx-auto mt-16 flex max-w-sm flex-col items-center gap-4 text-center">
        <p>Finish setting up your profile to see it here.</p>
        <Link href="/onboarding" className="btn btn-primary">Complete profile</Link>
      </main>
    );
  }

  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-md flex-col gap-6 p-6">
      <h1 className="section-title">Your profile</h1>

      {message && (
        <p className="rounded-full bg-white px-5 py-2 text-center text-sm font-semibold shadow" style={{ color: "var(--ink)" }}>
          {message}
        </p>
      )}

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[360px_1fr] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-6 lg:sticky lg:top-28">
          <div className="card flex flex-col items-center gap-4">
            {photoUrl ? (
              <div className="photo-card w-full">
                <img src={photoUrl} alt="Your photo" className="aspect-[3/4] w-full object-cover" />
                <div className="photo-caption">
                  <p className="text-lg font-bold">{nameLine(profile)}</p>
                </div>
              </div>
            ) : (
              <div
                className="flex aspect-[3/4] w-full items-center justify-center rounded-2xl"
                style={{ background: "#fff0f5", color: "var(--muted)" }}
              >
                No photo yet
              </div>
            )}

            {profile.verified && <span className="tag">✓ Verified</span>}

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="btn btn-ghost btn-sm"
            >
              {uploading ? "Uploading..." : "Update photo"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhoto}
            />
          </div>

          <div className="card flex flex-col gap-3">
            <p className="text-sm font-bold">Visibility</p>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              {profile.paused
                ? "Your profile is paused. It's hidden from Browse and from others' matches."
                : "Your profile is visible to matches on Browse."}
            </p>
            <button type="button" onClick={togglePause} className="btn btn-ghost">
              {profile.paused ? "Make my profile visible" : "Pause my profile"}
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <div className="card flex flex-col gap-4">
            <div>
              <h2 className="text-2xl font-bold">{nameLine(profile)}</h2>
              {profile.city && (
                <p className="text-sm" style={{ color: "var(--muted)" }}>{profile.city}</p>
              )}
            </div>

            {profile.bio && <p>{profile.bio}</p>}

            <Row label="I am" value={labelOf(GENDERS, profile.gender)} />
            <Row label="Profession" value={profile.profession} />
            <Row label="Looking for" value={labelOf(LOOKING_FOR, profile.looking_for)} />
            <Row label="I want" value={labelOf(INTENTS, profile.intent)} />
            <Row label="Food" value={labelOf(FOOD, profile.food)} />

            <div className="grid gap-4 sm:grid-cols-2">
              <Chips label="Singers" items={profile.singers} />
              <Chips label="Music genres" items={profile.genres} />
              <Chips label="Movie genres" items={profile.movie_genres} />
              <Chips label="Languages" items={profile.languages} />
            </div>
            <Chips label="Interests" items={profile.interests} />

            <Link href="/onboarding" className="btn btn-primary">Edit profile</Link>
          </div>

          <PromptsCard
            userId={user.id}
            prompts={profile.prompts}
            onSaved={(list) => setProfile((prev) => ({ ...prev, prompts: list }))}
          />

          <form onSubmit={saveContact} className="card flex flex-col gap-3">
            <p className="text-sm font-bold">Contact to share (optional)</p>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              Add an Instagram handle or similar. It's never shown on your profile. Matches can see it only after you both accept a contact exchange in chat.
            </p>
            <input
              className="field"
              placeholder="e.g. @yourhandle"
              maxLength={100}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm">
              {savedContact ? "Update contact" : "Save contact"}
            </button>
          </form>

          <div className="card flex flex-col gap-3 border-2 border-rose-100">
            <p className="text-sm font-bold text-rose-600">Delete my account</p>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              This permanently deletes your profile, photos, likes, matches, and messages. It can't be undone.
            </p>
            <input
              className="field"
              placeholder="Type DELETE to confirm"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
            />
            <button
              type="button"
              onClick={deleteAccount}
              disabled={deleting}
              className="btn btn-danger"
            >
              {deleting ? "Deleting..." : "Delete my account"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}