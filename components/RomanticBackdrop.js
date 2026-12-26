"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const SHOW_ON = ["/browse", "/matches"];
const PETAL_COUNT = 14;

function HugArt() {
  return (
    <svg viewBox="0 0 200 260" className="h-full w-full" fill="#e11d48" aria-hidden="true">
      <path d="M100 26c-8-10-22-4-18 8 3 8 18 16 18 16s15-8 18-16c4-12-10-18-18-8z" fill="#ff4d6d" />
      <circle cx="72" cy="78" r="26" />
      <path d="M40 250c0-80 10-124 32-146 22 22 32 66 32 146z" />
      <circle cx="128" cy="78" r="26" />
      <path d="M96 250c0-80 10-124 32-146 22 22 32 66 32 146z" />
      <path d="M62 150c20 14 56 14 76 0" stroke="#e11d48" strokeWidth="14" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function ProposalArt() {
  return (
    <svg viewBox="0 0 200 260" className="h-full w-full" aria-hidden="true">
      <circle cx="100" cy="150" r="46" fill="none" stroke="#a855f7" strokeWidth="12" />
      <polygon points="100,88 116,110 100,128 84,110" fill="#ff4d6d" />
      <path d="M100 40c-8-10-22-4-18 8 3 8 18 16 18 16s15-8 18-16c4-12-10-18-18-8z" fill="#ff4d6d" />
      <path d="M40 90c-6-8-16-4-13 4 2 5 13 10 13 10s11-5 13-10c3-8-7-12-13-4z" fill="#ff8fab" />
      <path d="M160 200c-6-8-16-4-13 4 2 5 13 10 13 10s11-5 13-10c3-8-7-12-13-4z" fill="#ff8fab" />
    </svg>
  );
}

export default function RomanticBackdrop() {
  const pathname = usePathname();
  const show = SHOW_ON.includes(pathname);
  const [petals, setPetals] = useState([]);

  useEffect(() => {
    if (!show) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      setPetals([]);
      return;
    }
    setPetals(
      Array.from({ length: PETAL_COUNT }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 12,
        duration: 10 + Math.random() * 8,
        size: 12 + Math.random() * 10,
        drift: Math.random() * 60 - 30,
      }))
    );
  }, [show]);

  if (!show) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden" style={{ zIndex: 0 }}>
      <style>{`
        @keyframes petalFall {
          0% { transform: translate3d(0, -12vh, 0) rotate(0deg); }
          100% { transform: translate3d(var(--drift), 112vh, 0) rotate(360deg); }
        }
      `}</style>

      <div className="absolute left-2 top-24 hidden h-[55vh] w-[18vw] min-w-[160px] max-w-[260px] opacity-[0.14] md:block lg:left-6">
        <HugArt />
      </div>

      <div className="absolute right-2 top-24 hidden h-[55vh] w-[18vw] min-w-[160px] max-w-[260px] opacity-[0.14] md:block lg:right-6">
        <ProposalArt />
      </div>

      {petals.map((p) => (
        <svg
          key={p.id}
          viewBox="0 0 24 24"
          className="absolute top-0"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size,
            opacity: 0.3,
            fill: "#ff8fab",
            animation: `petalFall ${p.duration}s linear ${p.delay}s infinite`,
            "--drift": `${p.drift}px`,
          }}
        >
          <path d="M12 2C7 6 4 9 6 14c1.5 3.5 4 5 6 8 2-3 4.5-4.5 6-8 2-5-1-8-6-12z" />
        </svg>
      ))}
    </div>
  );
}