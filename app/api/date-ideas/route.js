import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const MAPS = "https://www.google.com/maps/search/?api=1&query=";

// Must match the kinds list in the save_date_ideas function in Supabase.
const KINDS = [
  "dinner", "lunch", "cafe", "movie", "park", "walk", "dessert",
  "board games", "live music", "bowling", "museum", "art gallery",
  "bookstore", "sports match", "food court",
];

const TITLE_BY_KIND = {
  dinner: "Dinner together",
  lunch: "A relaxed lunch",
  cafe: "Coffee and a long chat",
  movie: "Watch a movie",
  park: "A slow walk in a park",
  walk: "A walk and a talk",
  dessert: "Something sweet and a stroll",
  "board games": "A few rounds of board games",
  "live music": "Live music night",
  bowling: "A friendly game of bowling",
  museum: "Wander through a museum",
  "art gallery": "Look at art together",
  bookstore: "Browse books together",
  "sports match": "Watch a match together",
  "food court": "Try a few small dishes",
};

const KIND_BY_INTEREST = {
  Cooking: "dinner",
  Coffee: "cafe",
  Coding: "cafe",
  Startups: "cafe",
  Reading: "bookstore",
  Photography: "art gallery",
  Art: "art gallery",
  Gaming: "board games",
  Fitness: "walk",
  Hiking: "walk",
  Dance: "live music",
  Movies: "movie",
  Cricket: "sports match",
  Football: "sports match",
  Travel: "museum",
};

// Searches the outing type only. On a phone, Maps uses the user's own location.
function mapsLink(kind) {
  return MAPS + encodeURIComponent(kind);
}

function fallbackIdeas(sharedInterests) {
  const kinds = [];
  for (const interest of sharedInterests) {
    const kind = KIND_BY_INTEREST[interest];
    if (kind && !kinds.includes(kind)) kinds.push(kind);
  }
  for (const kind of ["lunch", "park", "dessert"]) {
    if (kinds.length >= 3) break;
    if (!kinds.includes(kind)) kinds.push(kind);
  }

  return kinds.slice(0, 3).map((kind) => {
    const interest = sharedInterests.find((i) => KIND_BY_INTEREST[i] === kind);
    return {
      title: TITLE_BY_KIND[kind],
      kind,
      reason: interest
        ? `You both like ${interest.toLowerCase()}.`
        : "An easy, relaxed first meeting.",
      mapsUrl: mapsLink(kind),
    };
  });
}

// Sends only shared interests and food preferences. No names, photos, messages or cities.
async function modelIdeas(sharedInterests, foodPreferences, apiKey) {
  const prompt =
    "Suggest exactly three first-date ideas. Each idea must use one of these outing types: " +
    KINDS.join(", ") +
    ". Do not mention any city, area, place name, business or brand. " +
    'Reply with only a JSON array of three objects with keys "title" (max 60 characters), ' +
    '"kind" (one of the outing types) and "reason" (one sentence, max 160 characters, tied to the shared interests). ' +
    "Input: " +
    JSON.stringify({ sharedInterests, foodPreferences });

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-haiku-5-5",
      max_tokens: 600,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`model returned ${res.status}`);

  const data = await res.json();
  const text = (data.content || [])
    .map((block) => block.text || "")
    .join("")
    .replace(/```json|```/g, "")
    .trim();

  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed) || parsed.length !== 3) throw new Error("unexpected shape");

  return parsed.map((p) => {
    if (!KINDS.includes(p.kind)) throw new Error("unknown kind");
    return {
      title: String(p.title || TITLE_BY_KIND[p.kind]).slice(0, 80),
      kind: p.kind,
      reason: String(p.reason || "").slice(0, 200),
      mapsUrl: mapsLink(p.kind),
    };
  });
}

export async function POST(request) {
  try {
    // Read the settings with exact names, so a missing one is reported by name.
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const missing = [];
    if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
    if (!anonKey) missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
    if (missing.length) {
      return Response.json(
        {
          error:
            "The server cannot see these settings: " +
            missing.join(", ") +
            ". On Vercel, check they are under this project's Environment Variables, then redeploy.",
        },
        { status: 500 }
      );
    }

    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const body = await request.json().catch(() => ({}));
    const otherId = body.otherId;

    if (!token || !otherId) {
      return Response.json(
        { error: "Your sign-in or match details are missing. Log out, log back in, and try again." },
        { status: 400 }
      );
    }

    // Calls run as the signed-in user, so the database rules apply to every step.
    const supabase = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const state = await supabase.rpc("date_plan_state", { other: otherId });
    if (state.error) {
      return Response.json({ error: "Checking the plan: " + state.error.message }, { status: 400 });
    }
    if (state.data?.ideas) {
      return Response.json({ ideas: state.data.ideas });
    }

    const ctxRes = await supabase.rpc("date_context", { other: otherId });
    if (ctxRes.error) {
      return Response.json({ error: "Reading shared interests: " + ctxRes.error.message }, { status: 400 });
    }
    const ctx = ctxRes.data || {};
    const sharedInterests = Array.isArray(ctx.sharedInterests) ? ctx.sharedInterests : [];
    const foodPreferences = [ctx.foodMine, ctx.foodTheirs].filter(Boolean);

    let ideas;
    try {
      ideas = process.env.ANTHROPIC_API_KEY
        ? await modelIdeas(sharedInterests, foodPreferences, process.env.ANTHROPIC_API_KEY)
        : fallbackIdeas(sharedInterests);
    } catch {
      // If the model is unavailable or returns something unexpected, use the free suggestions.
      ideas = fallbackIdeas(sharedInterests);
    }

    const save = await supabase.rpc("save_date_ideas", { other: otherId, ideas_in: ideas });
    if (save.error) {
      return Response.json({ error: "Saving the ideas: " + save.error.message }, { status: 400 });
    }

    // Return what is stored, in case the other person saved their set first.
    const after = await supabase.rpc("date_plan_state", { other: otherId });
    return Response.json({ ideas: after.data?.ideas || ideas });
  } catch (err) {
    return Response.json({ error: "Server error: " + (err?.message || "unknown") }, { status: 500 });
  }
}