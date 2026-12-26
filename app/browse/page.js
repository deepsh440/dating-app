"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { matchBreakdown } from "../../lib/match";
import { getPhotoUrl } from "../../lib/photos";
import {
  INTENTS,
  FOOD,
  LANGUAGES,
  GENRES,
  SINGERS,
  MOVIE_GENRES,
  INTERESTS,
} from "../../lib/options";
import LikeButton from "../../components/LikeButton";
import CountdownUnlike from "../../components/CountdownUnlike";

const asOptions = (list) => list.map((v) => ({ value: v, label: v }));

const FILTER_SECTIONS = [
  { key: "intent", label: "What they want", options: INTENTS },
  { key: "food", label: "Food", options: FOOD },
  { key: "languages", label: "Languages", options: asOptions(LANGUAGES) },
  { key: "genres", label: "Music genres", options: asOptions(GENRES) },
  { key: "singers", label: "Singers", options: asOptions(SINGERS) },
  { key: "movie_genres", label: "Movie genres", options: asOptions(MOVIE_GENRES) },
  { key: "interests", label: "Interests", options: asOptions(INTERESTS) },
];

const emptyFilters = {
  intent: [],
  food: [],
  languages: [],
  genres: [],
  singers: [],
  movie_genres: [],
  interests: [],
};

const emptyDraft = {
  filters: emptyFilters,
  cityOnly: false,
  ageMin: "",
  ageMax: "",
};

const HIGHLIGHT_KEYS = ["singers", "genres", "movie_genres", "interests", "languages"];
const UNDO_WINDOW_MS = 10000;

// Both people must want the other's gender.
function isCompatible(me, other) {
  const iWant =
    me.looking_for === "everyone" ||
    (me.looking_for === "men" && other.gender === "man") ||
    (me.looking_for === "women" && other.gender === "woman");

  const theyWant =
    other.looking_for === "everyone" ||
    (other.looking_for === "men" && me.gender === "man") ||
    (other.looking_for === "women" && me.gender === "woman");

  return iWant && theyWant;
}

// Within a category: any selected option matches.
// Across categories: every category with a selection must match.
function matchesFilters(p, filters, cityOnly, myCity) {
  for (const key of Object.keys(filters)) {
    const selected = filters[key];
    if (selected.length === 0) continue;

    const value = p[key];
    if (Array.isArray(value)) {
      if (!value.some((v) => selected.includes(v))) return false;
    } else if (!selected.includes(value)) {
      return false;
    }
  }

  if (cityOnly && (p.city || "").trim().toLowerCase() !== myCity) return false;
  return true;
}

// The strongest shared items across all categories, most important first.
function topHighlights(rows, limit = 3) {
  return rows
    .filter((r) => HIGHLIGHT_KEYS.includes(r.key) && r.shared.length > 0)
    .sort((a, b) => b.weight - a.weight)
    .flatMap((r) => r.shared)
    .slice(0, limit);
}

function WhyYouMatch({ rows }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="btn btn-ghost w-full px-2 py-1 text-xs"
      >
        {open ? "Hide details" : "Why you match"}
      </button>

      {open && (
        <div className="fade-in mt-2 flex flex-col gap-2 text-left">
          {rows.map((r) => (
            <div key={r.key}>
              <div className="flex justify-between text-xs font-semibold">
                <span>{r.label}</span>
                <span style={{ color: r.matched ? "var(--brand-dark)" : "var(--muted)" }}>
                  {Math.round(r.value * 100)}%
                </span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {r.shared.length > 0 ? (
                  r.shared.map((item) => (
                    <span key={item} className="tag text-[10px]">
                      {item}
                    </span>
                  ))
                ) : (
                  <span className="text-[10px]" style={{ color: "var(--muted)" }}>
                    Nothing in common
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MatchPopup({ match, myPhoto, myName, onSayHello, onClose }) {
  if (!match) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-6" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="fade-in flex w-full max-w-sm flex-col items-center gap-5 rounded-3xl bg-white p-6 text-center shadow-2xl"
      >
        <p className="brand-text text-3xl font-extrabold">It's a match!</p>
        <p style={{ color: "var(--muted)" }}>
          You and {match.name} both liked each other.
        </p>

        <div className="flex items-center justify-center gap-4">
          {myPhoto ? (
            <img
              src={myPhoto}
              alt={myName}
              className="h-28 w-28 rounded-full object-cover shadow-lg"
            />
          ) : (
            <div className="h-28 w-28 rounded-full bg-pink-100" />
          )}
          <span className="text-3xl" aria-hidden="true">♥</span>
          {match.photoUrl ? (
            <img
              src={match.photoUrl}
              alt={match.name}
              className="h-28 w-28 rounded-full object-cover shadow-lg"
            />
          ) : (
            <div className="h-28 w-28 rounded-full bg-pink-100" />
          )}
        </div>

        <div className="flex w-full flex-col gap-2">
          <button onClick={onSayHello} className="btn btn-primary">
            Say hello
          </button>
          <button onClick={onClose} className="btn btn-ghost">
            Keep browsing
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BrowsePage() {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const [allProfiles, setAllProfiles] = useState([]);
  const [myProfile, setMyProfile] = useState(null);
  const [myPhotoUrl, setMyPhotoUrl] = useState(null);
  const [myCity, setMyCity] = useState("");

  // Applied filters: these decide which cards are shown.
  const [applied, setApplied] = useState(emptyDraft);

  // Draft filters: what the user is choosing in the panel. Nothing changes until Apply.
  const [draft, setDraft] = useState(emptyDraft);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [newMatch, setNewMatch] = useState(null);
  const [lastLike, setLastLike] = useState(null);
  const undoTimer = useRef(null);

  useEffect(() => {
    load();
    return () => clearTimeout(undoTimer.current);
  }, []);

  async function load() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setStatus("noUser");
      return;
    }
    const me = userData.user;
    setUser(me);

    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", me.id)
      .maybeSingle();

    if (!profile || !profile.verified) {
      setStatus("notVerified");
      return;
    }
    if (!profile.gender || !profile.looking_for) {
      setStatus("needsOnboarding");
      return;
    }

    setMyProfile(profile);
    setMyPhotoUrl(await getPhotoUrl(profile.photo_path));
    setMyCity((profile.city || "").trim().toLowerCase());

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

    const candidates = (others || [])
      .filter((p) => !likedIds.includes(p.id))
      .filter((p) => p.gender && p.looking_for)
      .filter((p) => isCompatible(profile, p));

    const withExtras = await Promise.all(
      candidates.map(async (p) => {
        const photoUrl = await getPhotoUrl(p.photo_path);
        const { score, rows } = matchBreakdown(profile, p);
        const highlights = topHighlights(rows);
        return { ...p, photoUrl, score, rows, highlights };
      })
    );

    withExtras.sort((a, b) => b.score - a.score);
    setAllProfiles(withExtras);
    setStatus("ready");
  }

  // Opening the panel starts from whatever is currently applied.
  function toggleFilters() {
    if (!filtersOpen) {
      setDraft(applied);
    }
    setFiltersOpen((o) => !o);
  }

  function toggleDraftOption(key, value) {
    setDraft((prev) => {
      const list = prev.filters[key];
      return {
        ...prev,
        filters: {
          ...prev.filters,
          [key]: list.includes(value)
            ? list.filter((v) => v !== value)
            : [...list, value],
        },
      };
    });
  }

  function applyFilters() {
    setApplied(draft);
    setFiltersOpen(false);
  }

  function clearAllFilters() {
    setDraft(emptyDraft);
    setApplied(emptyDraft);
  }

  function removeProfile(id) {
    setAllProfiles((prev) => prev.filter((p) => p.id !== id));
  }

  async function handleLike(profile) {
    setMessage("");

    const { error } = await supabase
      .from("likes")
      .insert({ from_id: user.id, to_id: profile.id });

    if (error) {
      setMessage(
        error.message.includes("Daily like limit")
          ? error.message
          : "Error: " + error.message
      );
      return;
    }

    const { data: theyLikedMe } = await supabase
      .from("likes")
      .select("from_id")
      .eq("from_id", profile.id)
      .eq("to_id", user.id)
      .maybeSingle();

    // A previous like is now final, so its card leaves the list.
    if (lastLike) {
      clearTimeout(undoTimer.current);
      removeProfile(lastLike.profile.id);
    }

    const at = Date.now();
    setLastLike({ profile, at });

    // The card stays visible with a countdown Unlike button, then leaves.
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => {
      removeProfile(profile.id);
      setLastLike(null);
    }, UNDO_WINDOW_MS);

    if (theyLikedMe) {
      setNewMatch(profile);
    } else {
      setMessage(`You liked ${profile.name}.`);
    }
  }

  async function undoLike() {
    if (!lastLike || !user) return;
    clearTimeout(undoTimer.current);

    await supabase
      .from("likes")
      .delete()
      .eq("from_id", user.id)
      .eq("to_id", lastLike.profile.id);

    setLastLike(null);
    setMessage(`Unliked ${lastLike.profile.name}.`);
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

  if (status === "notVerified") {
    return (
      <main className="card fade-in mx-auto mt-16 flex max-w-sm flex-col items-center gap-4 text-center">
        <p>Verify your profile before you can browse.</p>
        <Link href="/verify" className="btn btn-primary">Go to verification</Link>
      </main>
    );
  }

  if (status === "needsOnboarding") {
    return (
      <main className="card fade-in mx-auto mt-16 flex max-w-sm flex-col items-center gap-4 text-center">
        <p>Finish your profile so we can find your matches.</p>
        <Link href="/onboarding" className="btn btn-primary">Complete profile</Link>
      </main>
    );
  }

  // Counts only the applied filters, so the badge matches what the cards show.
  const activeCount =
    Object.values(applied.filters).reduce((sum, list) => sum + list.length, 0) +
    (applied.cityOnly ? 1 : 0) +
    (applied.ageMin ? 1 : 0) +
    (applied.ageMax ? 1 : 0);

  const visible = allProfiles.filter((p) => {
    if (!matchesFilters(p, applied.filters, applied.cityOnly, myCity)) return false;
    if (applied.ageMin && p.age < Number(applied.ageMin)) return false;
    if (applied.ageMax && p.age > Number(applied.ageMax)) return false;
    return true;
  });

  // The draft count shows how many filters are chosen but not yet applied.
  const draftCount =
    Object.values(draft.filters).reduce((sum, list) => sum + list.length, 0) +
    (draft.cityOnly ? 1 : 0) +
    (draft.ageMin ? 1 : 0) +
    (draft.ageMax ? 1 : 0);

  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-6xl flex-col items-center gap-4 px-3 py-6">
      <h1 className="section-title">Browse profiles</h1>

      {message && (
        <p className="rounded-full bg-white px-4 py-2 text-center text-sm font-semibold text-rose-600 shadow">
          {message}
        </p>
      )}

      <div className="flex w-full max-w-3xl flex-col gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleFilters}
            className="btn btn-ghost btn-sm"
          >
            {filtersOpen ? "Hide filters" : "Show filters"}
            {!filtersOpen && activeCount > 0 && (
              <span
                className="ml-2 rounded-full px-2 py-0.5 text-xs font-bold text-white"
                style={{ background: "linear-gradient(90deg, var(--brand), var(--accent))" }}
              >
                {activeCount}
              </span>
            )}
          </button>

          {(activeCount > 0 || draftCount > 0) && (
            <button type="button" onClick={clearAllFilters} className="btn btn-ghost btn-sm">
              Clear all
            </button>
          )}
        </div>

        {filtersOpen && (
          <div className="card fade-in flex flex-col gap-5 text-left">
            <div>
              <p className="mb-2 text-sm font-bold">Age</p>
              <div className="flex items-center gap-2">
                <input
                  className="field"
                  type="number"
                  min={18}
                  max={99}
                  placeholder="From"
                  value={draft.ageMin}
                  onChange={(e) => setDraft((d) => ({ ...d, ageMin: e.target.value }))}
                />
                <span style={{ color: "var(--muted)" }}>to</span>
                <input
                  className="field"
                  type="number"
                  min={18}
                  max={99}
                  placeholder="To"
                  value={draft.ageMax}
                  onChange={(e) => setDraft((d) => ({ ...d, ageMax: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-bold">Location</p>
              <div className="flex flex-wrap gap-2">
                <Chip
                  selected={draft.cityOnly}
                  onClick={() => setDraft((d) => ({ ...d, cityOnly: !d.cityOnly }))}
                >
                  Only my city
                </Chip>
              </div>
            </div>

            {FILTER_SECTIONS.map((section) => (
              <div key={section.key}>
                <p className="mb-2 text-sm font-bold">
                  {section.label}
                  {draft.filters[section.key].length > 0 && (
                    <span className="ml-2 font-normal" style={{ color: "var(--muted)" }}>
                      ({draft.filters[section.key].length} selected)
                    </span>
                  )}
                </p>
                <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                  {section.options.map((opt) => (
                    <Chip
                      key={opt.value}
                      selected={draft.filters[section.key].includes(opt.value)}
                      onClick={() => toggleDraftOption(section.key, opt.value)}
                    >
                      {opt.label}
                    </Chip>
                  ))}
                </div>
              </div>
            ))}

            <button type="button" onClick={applyFilters} className="btn btn-primary w-full">
              Apply filters
            </button>
          </div>
        )}

        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Showing {visible.length} of {allProfiles.length} people
        </p>
      </div>

      {visible.length === 0 ? (
        <p className="card text-center">
          {allProfiles.length === 0
            ? "No new matches right now. Check back soon!"
            : "No one matches these filters. Try removing a few."}
        </p>
      ) : (
        <>
          <p className="text-sm font-semibold" style={{ color: "var(--muted)" }}>
            Scroll down to see more
          </p>

          <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {visible.map((p) => {
              const isJustLiked = lastLike && lastLike.profile.id === p.id;
              const firstPrompt = Array.isArray(p.prompts)
                ? p.prompts.find((x) => x && x.prompt && x.answer)
                : null;
              return (
                <div key={p.id} className="card relative flex flex-col items-center gap-2 p-3">
                  <span
                    className="absolute right-2 top-2 z-10 rounded-full px-2 py-0.5 text-xs font-bold text-white"
                    style={{ background: "linear-gradient(90deg, var(--brand), var(--accent))" }}
                  >
                    {p.score}%
                  </span>

                  {p.photoUrl ? (
                    <img
                      src={p.photoUrl}
                      alt={p.name}
                      className="aspect-[3/4] w-full rounded-xl object-cover"
                    />
                  ) : (
                    <div
                      className="flex aspect-[3/4] w-full items-center justify-center rounded-xl text-xs"
                      style={{ background: "#fff0f5", color: "var(--muted)" }}
                    >
                      No photo
                    </div>
                  )}

                  <h2 className="w-full truncate text-center text-base font-bold">
                    {p.name}, {p.age}
                    {p.profession && (
                      <span className="font-normal" style={{ color: "var(--muted)" }}>
                        {" "}({p.profession})
                      </span>
                    )}
                  </h2>

                  {p.city && (
                    <p className="w-full truncate text-center text-xs" style={{ color: "var(--muted)" }}>
                      {p.city}
                    </p>
                  )}

                  {firstPrompt && (
                    <div className="w-full rounded-xl bg-pink-50 p-2 text-center">
                      <p className="text-[11px] font-semibold" style={{ color: "var(--muted)" }}>
                        {firstPrompt.prompt}
                      </p>
                      <p className="text-xs font-bold" style={{ color: "var(--ink)" }}>
                        {firstPrompt.answer}
                      </p>
                    </div>
                  )}

                  {p.highlights.length > 0 && (
                    <p className="w-full truncate text-center text-xs font-semibold text-pink-600">
                      You both like: {p.highlights.join(", ")}
                    </p>
                  )}

                  <WhyYouMatch rows={p.rows} />

                  {isJustLiked ? (
                    <CountdownUnlike onUnlike={undoLike} until={lastLike.at + UNDO_WINDOW_MS} />
                  ) : (
                    <LikeButton onLike={() => handleLike(p)} />
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <MatchPopup
        match={newMatch}
        myPhoto={myPhotoUrl}
        myName={myProfile?.name}
        onSayHello={() => {
          setNewMatch(null);
          window.location.href = "/matches";
        }}
        onClose={() => {
          setMessage(`It's a match with ${newMatch?.name}!`);
          setNewMatch(null);
        }}
      />
    </main>
  );
}

function Chip({ selected, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full border-2 px-3 py-1 text-sm font-semibold transition hover:scale-105"
      style={{
        borderColor: selected ? "var(--brand)" : "#f0d6e0",
        background: selected ? "linear-gradient(90deg, var(--brand), #ff758f)" : "#fff",
        color: selected ? "#fff" : "var(--ink)",
      }}
    >
      {children}
    </button>
  );
}