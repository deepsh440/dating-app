"use client";

import { useState } from "react";

export default function LikeButton({ onLike }) {
  const [animating, setAnimating] = useState(false);

  function handleClick() {
    if (animating) return;
    setAnimating(true);
    setTimeout(() => {
      onLike();
    }, 450);
  }

  return (
    <>
      <style>{`
        @keyframes heartPop {
          0% { transform: scale(1); }
          30% { transform: scale(1.5); }
          60% { transform: scale(0.85); }
          100% { transform: scale(1); }
        }
        @keyframes heartFloat {
          0% { opacity: 1; transform: translate(-50%, 0) scale(0.6); }
          100% { opacity: 0; transform: translate(-50%, -80px) scale(1.4); }
        }
      `}</style>
      <button
        type="button"
        onClick={handleClick}
        className="btn btn-primary"
        style={{ position: "relative", padding: "0.7rem 2rem" }}
      >
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="currentColor"
          style={{ animation: animating ? "heartPop 0.45s ease" : "none" }}
        >
          <path d="M12 21s-7-4.35-9.5-8.5C.9 9.1 2.5 5 6.5 5c2.1 0 3.5 1.2 4.5 2.6C12 6.2 13.4 5 15.5 5c4 0 5.6 4.1 4 7.5C19 16.65 12 21 12 21z" />
        </svg>
        <span>Like</span>
        {animating && (
          <span
            style={{
              position: "absolute",
              left: "50%",
              top: 0,
              pointerEvents: "none",
              fontSize: "1.5rem",
              animation: "heartFloat 0.6s ease-out forwards",
            }}
          >
            ❤️
          </span>
        )}
      </button>
    </>
  );
}