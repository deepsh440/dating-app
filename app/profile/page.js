"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

export default function ProfilePage() {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [bio, setBio] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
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

      if (data) {
        setName(data.name);
        setAge(String(data.age));
        setBio(data.bio || "");
        if (data.photo_path) {
          const { data: signed } = await supabase.storage
            .from("profile-photos")
            .createSignedUrl(data.photo_path, 3600);
          if (signed) setPhotoUrl(signed.signedUrl);
        }
      }
      setStatus("ready");
    }
    load();
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setMessage("");

    const { error } = await supabase.from("profiles").upsert({
      id: user.id,
      name,
      age: Number(age),
      bio,
    });

    setMessage(error ? "Error: " + error.message : "Profile saved.");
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
      setMessage("Save your profile details first, then upload a photo.");
    } else {
      const { data: signed } = await supabase.storage
        .from("profile-photos")
        .createSignedUrl(path, 3600);
      if (signed) setPhotoUrl(signed.signedUrl);
      setMessage("Photo saved.");
    }

    setUploading(false);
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
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold">Your profile</h1>

      {photoUrl && (
        <img src={photoUrl} alt="Your photo" className="h-40 w-40 rounded object-cover" />
      )}
      <input type="file" accept="image/*" onChange={handlePhoto} disabled={uploading} />
      {uploading && <p>Uploading photo...</p>}

      <form onSubmit={handleSave} className="flex w-full max-w-sm flex-col gap-3">
        <input
          type="text"
          placeholder="Name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded border p-2"
        />
        <input
          type="number"
          placeholder="Age (18 or older)"
          required
          min={18}
          max={99}
          value={age}
          onChange={(e) => setAge(e.target.value)}
          className="rounded border p-2"
        />
        <textarea
          placeholder="A short bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          className="rounded border p-2"
          rows={4}
        />
        <button type="submit" className="rounded bg-black p-2 text-white">
          Save profile
        </button>
      </form>
      {message && <p className="max-w-sm text-center">{message}</p>}
    </main>
  );
}