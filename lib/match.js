import { INTENTS, FOOD } from "./options";

// Weights add up to 100. Each category gives a value from 0 to 1.
// The % match is the sum of (weight × value).
const WEIGHTS = {
  singers: 25,
  genres: 15,
  movie_genres: 10,
  interests: 15,
  languages: 10,
  intent: 10,
  food: 5,
  city: 5,
  age: 5,
};

function listSimilarity(a = [], b = []) {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size === 0 && setB.size === 0) return { value: 0, shared: [] };
  const shared = [...setA].filter((x) => setB.has(x));
  const union = new Set([...setA, ...setB]).size;
  return { value: shared.length / union, shared };
}

function listRow(key, label, a, b) {
  const { value, shared } = listSimilarity(a, b);
  return { key, label, weight: WEIGHTS[key], value, matched: shared.length > 0, shared };
}

function singleRow(key, label, value, matched, detail) {
  return {
    key,
    label,
    weight: WEIGHTS[key],
    value,
    matched,
    shared: matched && detail ? [detail] : [],
  };
}

function foodValue(me, other) {
  if (!me.food || !other.food) return 0;
  if (me.food === other.food) return 1;
  if (me.food === "both" || other.food === "both") return 0.5;
  return 0;
}

export function matchBreakdown(me, other) {
  const rows = [
    listRow("singers", "Singers", me.singers, other.singers),
    listRow("genres", "Music genres", me.genres, other.genres),
    listRow("movie_genres", "Movie genres", me.movie_genres, other.movie_genres),
    listRow("interests", "Interests", me.interests, other.interests),
    listRow("languages", "Languages", me.languages, other.languages),
  ];

  const sameIntent = !!me.intent && me.intent === other.intent;
  const intentLabel = INTENTS.find((i) => i.value === other.intent)?.label;
  rows.push(singleRow("intent", "What you want", sameIntent ? 1 : 0, sameIntent, intentLabel));

  const fv = foodValue(me, other);
  const foodLabel = FOOD.find((f) => f.value === other.food)?.label;
  rows.push(singleRow("food", "Food", fv, fv > 0, foodLabel));

  const myCity = me.city?.trim().toLowerCase();
  const theirCity = other.city?.trim().toLowerCase();
  const sameCity = !!myCity && myCity === theirCity;
  rows.push(singleRow("city", "City", sameCity ? 1 : 0, sameCity, other.city));

  const ageGap = me.age != null && other.age != null ? Math.abs(me.age - other.age) : null;
  const ageValue = ageGap == null ? 0 : Math.max(0, 1 - ageGap / 10);
  rows.push(singleRow("age", "Age", ageValue, ageGap != null && ageGap <= 3, `${other.age}`));

  const score = Math.round(rows.reduce((sum, r) => sum + r.weight * r.value, 0));
  return { score, rows };
}

export function matchScore(me, other) {
  return matchBreakdown(me, other).score;
}