"use client";

import { useEffect, useState } from "react";

export default function CountdownUnlike({ onUnlike, until }) {
  const [left, setLeft] = useState(Math.max(0, until - Date.now()));

  useEffect(() => {
    const tick = () => setLeft(Math.max(0, until - Date.now()));
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [until]);

  const seconds = Math.ceil(left / 1000);
  const percent = Math.max(0, Math.min(100, (left / 10000) * 100));

  return (
    <button
      type="button"
      onClick={onUnlike}
      disabled={left <= 0}
      className="btn btn-ghost relative w-full gap-2 overflow-hidden"
      aria-label={`Unlike, ${seconds} seconds left`}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 14 4 9l5-5" />
        <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
      </svg>
      Unlike ({seconds}s)
      <span
        aria-hidden="true"
        className="absolute bottom-0 left-0 h-1"
        style={{
          width: `${percent}%`,
          background: "linear-gradient(90deg, var(--brand), var(--accent))",
        }}
      />
    </button>
  );
}