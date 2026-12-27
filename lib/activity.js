import { supabase } from "./supabase";
import { getPhotoUrl } from "./photos";

export const ACTIVITY_LIMIT = 15;
const SEEN_KEY = "notifications_seen_at";

export function getSeenAt() {
  if (typeof window === "undefined") return 0;
  return Number(window.localStorage.getItem(SEEN_KEY) || 0);
}

export function markSeen() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SEEN_KEY, String(Date.now()));
}

// Likes received and matches only. Messages are shown in Messages, not here.
export async function loadActivity(me) {
  const { data: likesIn, error: inError } = await supabase
    .from("likes")
    .select("from_id, created_at")
    .eq("to_id", me)
    .order("created_at", { ascending: false })
    .limit(ACTIVITY_LIMIT);
  if (inError) throw new Error("Likes: " + inError.message);

  const { data: likesOut, error: outError } = await supabase
    .from("likes")
    .select("to_id, created_at")
    .eq("from_id", me);
  if (outError) throw new Error("Likes: " + outError.message);

  const outTimes = {};
  (likesOut || []).forEach((l) => {
    outTimes[l.to_id] = l.created_at;
  });

  const raw = (likesIn || []).map((l) => {
    const back = outTimes[l.from_id];
    if (back) {
      // A match happens when the second like is made.
      const later = new Date(back) > new Date(l.created_at) ? back : l.created_at;
      return { kind: "match", id: l.from_id, at: later };
    }
    return { kind: "like", id: l.from_id, at: l.created_at };
  });

  raw.sort((a, b) => new Date(b.at) - new Date(a.at));
  const top = raw.slice(0, ACTIVITY_LIMIT);

  const ids = [...new Set(top.map((x) => x.id))];
  if (ids.length === 0) return [];

  const { data: profiles, error: profError } = await supabase
    .from("profiles")
    .select("id, name, photo_path")
    .in("id", ids);
  if (profError) throw new Error("Profiles: " + profError.message);

  const byId = {};
  for (const p of profiles || []) {
    byId[p.id] = { ...p, photoUrl: await getPhotoUrl(p.photo_path) };
  }

  return top.map((x) => ({ ...x, person: byId[x.id] })).filter((x) => x.person);
}