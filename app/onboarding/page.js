"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { PROMPTS } from "../../lib/prompts";
import {
  GENDERS,
  LOOKING_FOR,
  INTENTS,
  SINGERS,
  GENRES,
  INTERESTS,
  LANGUAGES,
  MOVIE_GENRES,
  FOOD,
} from "../../lib/options";

const TOTAL_STEPS = 6;
const SLOTS = 3;
const MAX_ANSWER = 150;

const emptyForm = {
  name: "",
  age: "",
  gender: "",
  city: "",
  profession: "",
  looking_for: "",
  intent: "",
  singers: [],
  genres: [],
  movie_genres: [],
  languages: [],
  food: "",
  interests: [],
  bio: "",
};

function Chip({ selected, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full border-2 px-4 py-2 text-sm font-semibold transition hover:scale-105"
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

function slotsFrom(saved) {
  const list = Array.isArray(saved) ? saved : [];
  return Array.from({ length: SLOTS }, (_, i) => ({
    prompt: list[i]?.prompt || "",
    answer: list[i]?.answer || "",
  }));
}

function cleanPrompts(slots) {
  return slots
    .filter((s) => s.prompt && s.answer.trim())
    .map((s) => ({ prompt: s.prompt, answer: s.answer.trim() }));
}

// Prompts are optional, but a half-filled one is not allowed.
function promptProblem(slots) {
  const partial = slots.some(
    (s) => (s.prompt && !s.answer.trim()) || (!s.prompt && s.answer.trim())
  );
  return partial ? "Each prompt needs both a question and an answer, or leave it empty." : "";
}

function validateStep(form, step) {
  if (step === 1) {
    const age = Number(form.age);
    if (!form.name.trim()) return "Please enter your name.";
    if (!(age >= 18 && age <= 99)) return "Age must be between 18 and 99.";
    if (!form.gender) return "Please choose your gender.";
    if (!form.city.trim()) return "Please enter your city.";
  }
  if (step === 2) {
    if (!form.looking_for) return "Choose who you're looking for.";
    if (!form.intent) return "Choose what you want from a connection.";
  }
  if (step === 3) {
    if (form.singers.length < 5) return `Pick at least 5 singers (you have ${form.singers.length}).`;
    if (form.genres.length < 1) return "Pick at least one music genre.";
  }
  if (step === 4) {
    if (form.movie_genres.length < 1) return "Pick at least one movie genre.";
    if (form.languages.length < 1) return "Pick at least one language.";
    if (!form.food) return "Choose your food preference.";
  }
  if (step === 5) {
    if (form.interests.length < 1) return "Pick at least one interest.";
  }
  return "";
}

export default function OnboardingPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(emptyForm);
  const [promptSlots, setPromptSlots] = useState(slotsFrom([]));
  const [savedPrompts, setSavedPrompts] = useState([]);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        router.push("/login");
        return;
      }
      setUser(userData.user);

      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userData.user.id)
        .maybeSingle();

      if (profile) {
        setIsEditing(!!profile.gender);
        setForm({
          name: profile.name || "",
          age: profile.age ? String(profile.age) : "",
          gender: profile.gender || "",
          city: profile.city || "",
          profession: profile.profession || "",
          looking_for: profile.looking_for || "",
          intent: profile.intent || "",
          singers: profile.singers || [],
          genres: profile.genres || [],
          movie_genres: profile.movie_genres || [],
          languages: profile.languages || [],
          food: profile.food || "",
          interests: profile.interests || [],
          bio: profile.bio || "",
        });
        const existing = Array.isArray(profile.prompts) ? profile.prompts : [];
        setSavedPrompts(existing);
        setPromptSlots(slotsFrom(existing));
      }
      setLoaded(true);
    }
    load();
  }, [router]);

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function toggle(field, value) {
    setForm((prev) => {
      const list = prev[field];
      return {
        ...prev,
        [field]: list.includes(value)
          ? list.filter((v) => v !== value)
          : [...list, value],
      };
    });
  }

  function updateSlot(i, field, value) {
    setPromptSlots((prev) =>
      prev.map((s, idx) => (idx === i ? { ...s, [field]: value } : s))
    );
  }

  function next() {
    const problem = validateStep(form, step);
    if (problem) {
      setMessage(problem);
      return;
    }
    setMessage("");
    setStep((s) => Math.min(TOTAL_STEPS, s + 1));
  }

  function back() {
    setMessage("");
    setStep((s) => Math.max(1, s - 1));
  }

  // skipPrompts: finish without changing prompts. New accounts keep none,
  // and existing accounts keep what they already have.
  async function finish(skipPrompts) {
    for (let s = 1; s <= 5; s++) {
      const problem = validateStep(form, s);
      if (problem) {
        setStep(s);
        setMessage(problem);
        return;
      }
    }

    const problem = skipPrompts ? "" : promptProblem(promptSlots);
    if (problem) {
      setStep(6);
      setMessage(problem);
      return;
    }

    const prompts = skipPrompts ? savedPrompts : cleanPrompts(promptSlots);

    setSaving(true);
    setMessage("");

    const { error } = await supabase.from("profiles").upsert({
      id: user.id,
      name: form.name.trim(),
      age: Number(form.age),
      gender: form.gender,
      city: form.city.trim(),
      profession: form.profession.trim() || null,
      looking_for: form.looking_for,
      intent: form.intent,
      singers: form.singers,
      genres: form.genres,
      movie_genres: form.movie_genres,
      languages: form.languages,
      food: form.food,
      interests: form.interests,
      bio: form.bio.trim(),
      prompts,
    });

    setSaving(false);

    if (error) {
      setMessage("Error: " + error.message);
      return;
    }
    router.push(isEditing ? "/profile" : "/verify");
  }

  if (!loaded) {
    return <main className="p-8 text-center">Loading...</main>;
  }

  const progress = (step / TOTAL_STEPS) * 100;

  return (
    <main className="fade-in mx-auto flex min-h-screen max-w-md flex-col gap-6 p-6">
      <div>
        <div
          className="mb-2 flex justify-between text-sm font-semibold"
          style={{ color: "var(--muted)" }}
        >
          <span>Step {step} of {TOTAL_STEPS}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-white">
          <div
            className="h-3 rounded-full transition-all duration-500"
            style={{
              width: `${progress}%`,
              background: "linear-gradient(90deg, var(--brand), var(--accent))",
            }}
          />
        </div>
      </div>

      <div className="card fade-in flex flex-col gap-5">
        {isEditing && (
          <p className="text-sm font-semibold" style={{ color: "var(--muted)" }}>
            Editing your profile
          </p>
        )}

        {step === 1 && (
          <>
            <h1 className="section-title">About you</h1>
            <input
              className="field"
              placeholder="Your name"
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
            />
            <input
              className="field"
              type="number"
              placeholder="Age (18 or older)"
              min={18}
              max={99}
              value={form.age}
              onChange={(e) => update("age", e.target.value)}
            />
            <input
              className="field"
              placeholder="City"
              value={form.city}
              onChange={(e) => update("city", e.target.value)}
            />
            <input
              className="field"
              placeholder="Profession (optional), e.g. Student, Designer"
              maxLength={60}
              value={form.profession}
              onChange={(e) => update("profession", e.target.value)}
            />
            <p className="font-semibold">I am a</p>
            <div className="flex flex-wrap gap-2">
              {GENDERS.map((g) => (
                <Chip
                  key={g.value}
                  selected={form.gender === g.value}
                  onClick={() => update("gender", g.value)}
                >
                  {g.label}
                </Chip>
              ))}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="section-title">What you're looking for</h1>
            <p className="font-semibold">I'm interested in</p>
            <div className="flex flex-wrap gap-2">
              {LOOKING_FOR.map((l) => (
                <Chip
                  key={l.value}
                  selected={form.looking_for === l.value}
                  onClick={() => update("looking_for", l.value)}
                >
                  {l.label}
                </Chip>
              ))}
            </div>
            <p className="font-semibold">I want</p>
            <div className="flex flex-wrap gap-2">
              {INTENTS.map((i) => (
                <Chip
                  key={i.value}
                  selected={form.intent === i.value}
                  onClick={() => update("intent", i.value)}
                >
                  {i.label}
                </Chip>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h1 className="section-title">Your music</h1>
            <p className="font-semibold">
              Pick at least 5 singers ({form.singers.length} selected)
            </p>
            <div className="flex max-h-64 flex-wrap gap-2 overflow-y-auto">
              {SINGERS.map((s) => (
                <Chip
                  key={s}
                  selected={form.singers.includes(s)}
                  onClick={() => toggle("singers", s)}
                >
                  {s}
                </Chip>
              ))}
            </div>
            <p className="font-semibold">Music genres you like</p>
            <div className="flex flex-wrap gap-2">
              {GENRES.map((g) => (
                <Chip
                  key={g}
                  selected={form.genres.includes(g)}
                  onClick={() => toggle("genres", g)}
                >
                  {g}
                </Chip>
              ))}
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h1 className="section-title">Movies, languages and food</h1>
            <p className="font-semibold">Movie genres you like</p>
            <div className="flex flex-wrap gap-2">
              {MOVIE_GENRES.map((m) => (
                <Chip
                  key={m}
                  selected={form.movie_genres.includes(m)}
                  onClick={() => toggle("movie_genres", m)}
                >
                  {m}
                </Chip>
              ))}
            </div>
            <p className="font-semibold">Languages you speak</p>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((l) => (
                <Chip
                  key={l}
                  selected={form.languages.includes(l)}
                  onClick={() => toggle("languages", l)}
                >
                  {l}
                </Chip>
              ))}
            </div>
            <p className="font-semibold">Food</p>
            <div className="flex flex-wrap gap-2">
              {FOOD.map((f) => (
                <Chip
                  key={f.value}
                  selected={form.food === f.value}
                  onClick={() => update("food", f.value)}
                >
                  {f.label}
                </Chip>
              ))}
            </div>
          </>
        )}

        {step === 5 && (
          <>
            <h1 className="section-title">Your interests</h1>
            <div className="flex flex-wrap gap-2">
              {INTERESTS.map((i) => (
                <Chip
                  key={i}
                  selected={form.interests.includes(i)}
                  onClick={() => toggle("interests", i)}
                >
                  {i}
                </Chip>
              ))}
            </div>
            <textarea
              className="field"
              rows={3}
              placeholder="A short bio (optional)"
              value={form.bio}
              onChange={(e) => update("bio", e.target.value)}
            />
          </>
        )}

        {step === 6 && (
          <>
            <h1 className="section-title">Add prompts</h1>
            <p className="text-center text-sm" style={{ color: "var(--muted)" }}>
              Prompts give people something to reply to. This step is optional. Skip it now and add them later from your profile.
            </p>
            {promptSlots.map((s, i) => {
              const taken = promptSlots
                .filter((x, idx) => idx !== i && x.prompt)
                .map((x) => x.prompt);
              const options = PROMPTS.filter((p) => !taken.includes(p));
              return (
                <div key={i} className="flex flex-col gap-2">
                  <select
                    className="field"
                    value={s.prompt}
                    onChange={(e) => updateSlot(i, "prompt", e.target.value)}
                  >
                    <option value="">Choose a prompt (optional)</option>
                    {options.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <textarea
                    className="field"
                    rows={2}
                    maxLength={MAX_ANSWER}
                    placeholder="Your answer"
                    value={s.answer}
                    onChange={(e) => updateSlot(i, "answer", e.target.value)}
                  />
                </div>
              );
            })}
          </>
        )}
      </div>

      {message && (
        <p className="rounded-full bg-white px-5 py-2 text-center font-semibold text-rose-600 shadow">
          {message}
        </p>
      )}

      <div className="flex justify-between gap-4">
        {step > 1 ? (
          <button type="button" className="btn btn-ghost" onClick={back}>
            Back
          </button>
        ) : (
          <span />
        )}

        {step < TOTAL_STEPS ? (
          <button type="button" className="btn btn-primary" onClick={next}>
            Next
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => finish(true)}
              disabled={saving}
            >
              {isEditing ? "Save without prompts" : "Skip for now"}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => finish(false)}
              disabled={saving}
            >
              {saving ? "Saving..." : isEditing ? "Save changes" : "Finish"}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}