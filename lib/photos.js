import { supabase } from "./supabase";

const cache = new Map();

export async function getPhotoUrl(path) {
  if (!path) return null;
  if (cache.has(path)) return cache.get(path);

  const { data, error } = await supabase.storage
    .from("profile-photos")
    .download(path);

  if (error || !data) { console.error("Photo error:", path, error); return null; }

  const url = URL.createObjectURL(data);
  cache.set(path, url);
  return url;
}