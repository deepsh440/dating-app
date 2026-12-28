import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const MAPS = "https://www.google.com/maps/search/?api=1&query=";

const PLACE_KINDS = [
  "cafe", "park", "bookstore", "live music venue", "bowling alley", "museum",
  "art gallery", "board game cafe", "dessert shop", "rooftop restaurant",
  "lakeside walk", "food court", "cinema", "sports bar",
];

const TITLE_BY_KIND = {
  cafe: "Coffee and a long conversation",
  park: "A slow walk and a good talk",
  bookstore: "Browse shelves together",
  "live music venue": "A relaxed live music evening",
  "bowling alley": "A friendly game of bowling",
  museum: "Wander through a museum",
  "art gallery": "Look at art and talk about it",
  "board game cafe": "Play a few board games",
  "dessert shop": "Something sweet and a stroll",
  "rooftop restaurant": "Dinner with a view",
  "lakeside walk": "A walk by the water",
  "food court": "Try a few small dishes together",
  cinema: "Catch a movie",
  "sports bar": "Watch a match together",
};

// Used when no AI key is set. Free, and it never needs a model.
const KIND_BY_INTEREST = {
  Coffee: "cafe",
  Coding: "cafe",
  Startups: "cafe",
  Reading: "bookstore",
  Photography: "art gallery",
  Art: "art gallery",
  Gaming: "board game cafe",
  Fitness: "lakeside walk",
  Hiking: "lakeside walk",
  Dance: "live music venue",
  Movies: "cinema",
  Cooking: "food court",
  Travel: "museum",
  Cricket: "sports bar",
  Football: "sports bar",
};

function cityList(ctx) {
  return [...new Set([ctx.cityMine, ctx.cityTheirs].filter(Boolean))];
}

function mapsLink(kind, cities) {
  const place = cities.length ? `${kind} in ${cities[0]}` : kind;
  return MAPS + encodeURIComponent(place);
}

function fallbackIdeas(ctx) {
  const shared = ctx.sharedInterests || [];
  const kinds = [];
  for (const interest of shared) {
    const kind = KIND_BY_INTEREST[interest];
    if (kind && !kinds.includes(kind)) kinds.push(kind);
  }
  for (const kind of ["cafe", "park", "dessert shop"]) {
    if (kinds.length >= 3) break;
    if (!kinds.includes(kind)) kinds.push(kind);
  }

  const cities = cityList(ctx);
  return kinds.slice(0, 3).map((kind) => {
    const matchedInterest = shared.find((i) => KIND_BY_INTEREST[i] === kind);
    return {
      title: TITLE_BY_KIND[kind],
      kind,
      reason: matchedInterest
        ? `Both of you are into ${matchedInterest.toLowerCase()}.`
        : "A relaxed, public place for a first meeting.",
      mapsUrl: mapsLink(kind, cities),
    };
  });
}

// Sends only shared interests, food preferences and cities. Never names, photos or messages.
async function modelIdeas(ctx, apiKey) {
  const cities = cityList(ctx);
  const input = {
    sharedInterests: ctx.sharedInterests || [],
    foodPreferences: [ctx.foodMine, ctx.foodTheirs].filter(Boolean),
    cities,
  };

  const prompt =
    "You suggest first-date ideas. Suggest exactly three kinds of PUBLIC places. " +
    "Do not name any business, brand or specific place. Use only a kind from this list: " +
    PLACE_KINDS.join(", ") +
    '. Reply with only a JSON array of three objects with keys "title" (max 60 characters), ' +
    '"kind" (from the list) and "reason" (one sentence, max 160 characters, tied to the shared interests). ' +
    "Input: " +
    JSON.stringify(input);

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
  if (!res.ok) throw new Error("model request failed");

  const data = await res.json();
  const text = (data.content || [])
    .map((block) => block.text || "")
    .join("")
    .replace(/```json|```/g, "")
    .trim();

  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed) || parsed.length !== 3) throw new Error("bad shape");

  return parsed.map((p) => {
    const kind = PLACE_KINDS.includes(p.kind) ? p.kind : "cafe";
    return {
      title: String(p.title || TITLE_BY_KIND[kind]).slice(0, 80),
      kind,
      reason: String(p.reason || "").slice(0, 200),
      mapsUrl: mapsLink(kind, cities),
    };
  });
}

export async function POST(request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const body = await request.json().catch(() => ({}));
  const otherId = body.otherId;

  if (!token || !otherId) {
    return Response.json({ error: "Missing details." }, { status: 400 });
  }

  // Calls run as the signed-in user, so the database rules apply to every step.
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    }
  );

  // Ideas are created once per pair. If they already exist, return them.
  const state = await supabase.rpc("date_plan_state", { other: otherId });
  if (state.error) return Response.json({ error: state.error.message }, { status: 400 });
  if (state.data?.ideas) return Response.json({ ideas: state.data.ideas });

  const ctxRes = await supabase.rpc("date_context", { other: otherId });
  if (ctxRes.error) return Response.json({ error: ctxRes.error.message }, { status: 400 });
  const ctx = ctxRes.data;

  let ideas;
  try {
    ideas = process.env.ANTHROPIC_API_KEY
      ? await modelIdeas(ctx, process.env.ANTHROPIC_API_KEY)
      : fallbackIdeas(ctx);
  } catch {
    // If the model fails or returns something unexpected, use the free suggestions instead.
    ideas = fallbackIdeas(ctx);
  }

  const save = await supabase.rpc("save_date_ideas", { other: otherId, ideas_in: ideas });
  if (save.error) return Response.json({ error: save.error.message }, { status: 400 });

  // Return what is stored, in case the other person saved their set first.
  const after = await supabase.rpc("date_plan_state", { other: otherId });
  return Response.json({ ideas: after.data?.ideas || ideas });
}