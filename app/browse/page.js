"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

export default function BrowsePage() {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const [profiles, setProfiles] = useState([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    load();
  }, []);

  async function load() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setStatus("noUser");
      return;
    }
    const me = userData.user;
    setUser(me);

    const { data: myProfile } = await supabase
      .from("profiles")
      .select("verified")
      .eq("id", me.id)
      .maybeSingle();

    if (!myProfile || !myProfile.verified) {
      setStatus("notVerified");
      return;
    }

    const { data: liked } = await supabase
      .from("likes")
      .select("to_id")
      .eq("from_id", me.id);
    const likedIds = (liked || []).map((l) => l.to_id);

    const { data: others } = await supabase
      .from("profiles")
      .select("*")
      .eq("verified", true)
      .neq("id", me.id);

    const visible = (others || []).filter((p) => !likedIds.includes(p.id));

    const withPhotos = await Promise.all(
      visible.map(async (p) => {
        let photoUrl = null;
        if (p.photo_path) {
          const { data: signed } = await supabase.storage
            .from("profile-photos")
            .createSignedUrl(p.photo_path, 3600);
          photoUrl = signed ? signed.signedUrl : null;
        }
        return { ...p, photoUrl };
      })
    );

    setProfiles(withPhotos);
    setStatus("ready");
  }

  async function handleLike(profile) {
    setMessage("");

    const { error } = await supabase
      .from("likes")
      .insert({ from_id: user.id, to_id: profile.id });

    if (error) {
      setMessage("Error: " + error.message);
      return;
    }

    const { data: theyLikedMe } = await supabase
      .from("likes")
      .select("from_id")
      .eq("from_id", profile.id)
      .eq("to_id", user.id)
      .maybeSingle();

    setProfiles((prev) => prev.filter((p) => p.id !== profile.id));
    setMessage(
      theyLikedMe
        ? `It's a match with ${profile.name}!`
        : `You liked ${profile.name}.`
    );
  }

  if (status === "loading") {
    return <main className="p-8">Loading...</main>;
  }

  if (status === "noUser") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
        <p>You need to sign up first.</p>
        <Link href="/signup" className="underline">Go to signup</Link>
      </main>
    );
  }

  if (status === "notVerified") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
        <p>Verify your profile before you can browse.</p>
        <Link href="/verify" className="underline">Go to verification</Link>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center gap-6 p-8">
      <h1 className="text-2xl font-semibold">Browse profiles</h1>
      {message && <p className="text-center">{message}</p>}
      {profiles.length === 0 && <p>No new profiles right now.</p>}
      {profiles.map((p) => (
        <div key={p.id} className="flex w-full max-w-sm flex-col items-center gap-3 rounded border p-4">
          {p.photoUrl && (
            <img src={p.photoUrl} alt={p.name} className="h-64 w-64 rounded object-cover" />
          )}
          <h2 className="text-xl font-semibold">{p.name}, {p.age}</h2>
          {p.bio && <p className="text-center">{p.bio}</p>}
          <button
            onClick={() => handleLike(p)}
            className="rounded bg-black px-6 py-2 text-white"
          >
            Like
          </button>
        </div>
      ))}
    </main>
  );
}