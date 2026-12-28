"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export default function MatchPopup({ match, myPhoto, myName, onSayHello, onClose }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Rendered at the top of the page, so the page layout can't push it off-centre.
  if (!match || !mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex h-[100dvh] w-screen items-center justify-center bg-black/50 p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-sm flex-col items-center gap-5 rounded-3xl bg-white p-6 text-center shadow-2xl"
      >
        <p className="brand-text text-3xl font-extrabold">It's a match!</p>
        <p style={{ color: "var(--muted)" }}>
          You and {match.name} both liked each other.
        </p>

        <div className="flex items-center justify-center gap-4">
          {myPhoto ? (
            <img src={myPhoto} alt={myName} className="h-28 w-28 rounded-full object-cover shadow-lg" />
          ) : (
            <div className="h-28 w-28 rounded-full bg-pink-100" />
          )}
          <span className="text-3xl" aria-hidden="true">♥</span>
          {match.photoUrl ? (
            <img src={match.photoUrl} alt={match.name} className="h-28 w-28 rounded-full object-cover shadow-lg" />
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
    </div>,
    document.body
  );
}