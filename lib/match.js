// Weights add up to 100. Each row says how much it can contribute,
// and how well the pair matches on it, from 0 to 1.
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

const LABELS = {
  singers: "Singers",
  genres: "Music genres",
  movie_genres: "Movie genres",
  interests: "Interests",
  languages: "Languages",
  intent: "What they want",
  food: "Food",
  city: "City",
  age: "Age",
};

const LIST_KEYS = ["singers", "genres", "movie_genres", "interests", "languages"];

// Sharing this many items in a list counts as a full match for that list.
// Someone listing 15 singers still gets full credit for sharing 3 of them.
const FULL_CREDIT_ITEMS = 3;

function listRow(key, a, b) {
  const listA = Array.isArray(a) ? a : [];
  const listB = Array.isArray(b) ? b : [];
  const shared = listA.filter((x) => listB.includes(x));

  const smaller = Math.min(listA.length, listB.length);
  if (smaller === 0) return { key, shared: [], value: 0 };

  const target = Math.min(FULL_CREDIT_ITEMS, smaller);
  return { key, shared, value: Math.min(1, shared.length / target) };
}

function exactRow(key, a, b) {
  const x = String(a ?? "").trim().toLowerCase();
  const y = String(b ?? "").trim().toLowerCase();
  const same = x !== "" && x === y;
  return { key, shared: same ? [String(a).trim()] : [], value: same ? 1 : 0 };
}

// Ages within 10 years still get partial credit, closer ages get more.
function ageRow(a, b) {
  const x = Number(a);
  const y = Number(b);
  if (!x || !y) return { key: "age", shared: [], value: 0 };

  const diff = Math.abs(x - y);
  return {
    key: "age",
    shared: diff <= 3 ? ["Within 3 years"] : [],
    value: Math.max(0, 1 - diff / 10),
  };
}

export function matchBreakdown(me, other) {
  const raw = [
    ...LIST_KEYS.map((k) => listRow(k, me[k], other[k])),
    exactRow("intent", me.intent, other.intent),
    exactRow("food", me.food, other.food),
    exactRow("city", me.city, other.city),
    ageRow(me.age, other.age),
  ];

  const rows = raw.map((r) => ({
    key: r.key,
    label: LABELS[r.key],
    weight: WEIGHTS[r.key],
    value: r.value,
    matched: r.value > 0,
    shared: r.shared,
  }));

  const score = Math.round(rows.reduce((sum, r) => sum + r.weight * r.value, 0));
  return { score, rows };
}