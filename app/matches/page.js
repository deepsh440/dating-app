"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

export default function MatchesPage() {
  const [status, setStatus] = useState("loading");
  const [matches, setMatches] = useState([]);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setStatus("noUser");
      return;
    }
    const me = userData.user.id;

    const { data: likes } = await supabase
      .from("likes")
      .select("from_id, to_id")
      .or(`from_id.eq.${me},to_id.eq.${me}`);

    const iLiked = new Set((likes || []).filter((l) => l.from_id === me).map((l) => l.to_id));
    const likedMe = new Set((likes || []).filter((l) => l.to_id === me).map((l) => l.from_id));
    const matchIds = [...iLiked].filter((id) => likedMe.has(id));

    if (matchIds.length === 0) {
      setMatches([]);
      setStatus("ready");
      return;
    }

    const { data: profiles } = await supabase
      .from("profiles")
      .select("*")
      .in("id", matchIds);

    const withPhotos = await Promise.all(
      (profiles || []).map(async (p) => {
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

    setMatches(withPhotos);
    setStatus("ready");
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

  return (
    <main className="flex min-h-screen flex-col items-center gap-6 p-8">
      <h1 className="text-2xl font-semibold">Your matches</h1>
      {matches.length === 0 && <p>No matches yet. Keep liking profiles on the browse page.</p>}
      {matches.map((p) => (
        <div key={p.id} className="flex w-full max-w-sm flex-col items-center gap-3 rounded border p-4">
          {p.photoUrl && (
            <img src={p.photoUrl} alt={p.name} className="h-48 w-48 rounded object-cover" />
          )}
          <h2 className="text-xl font-semibold">{p.name}, {p.age}</h2>
          {p.bio && <p className="text-center">{p.bio}</p>}
        </div>
      ))}
    </main>
  );
}