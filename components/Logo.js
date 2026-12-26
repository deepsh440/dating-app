import Link from "next/link";

export default function Logo({ className = "" }) {
  return (
    <Link
      href="/"
      className={`inline-flex items-center font-extrabold tracking-tight text-3xl md:text-2xl ${className}`}
    >
      <span className="brand-text">Dating</span>
      <span className="ml-1 inline-flex items-center">
        <svg viewBox="0 0 24 22" width="1.15em" height="1.05em" aria-hidden="true">
          <defs>
            <linearGradient id="logoHeart" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ff4d6d" />
              <stop offset="1" stopColor="#a855f7" />
            </linearGradient>
          </defs>
          <path
            d="M12 21s-9-5.6-9-11.3C3 6.4 5.2 4 8 4c1.7 0 3 .9 4 2.2C13 4.9 14.3 4 16 4c2.8 0 5 2.4 5 5.7C21 15.4 12 21 12 21z"
            fill="url(#logoHeart)"
          />
          <text x="12" y="14.5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff" fontFamily="inherit">
            A
          </text>
        </svg>
        <span className="brand-text">pp</span>
      </span>
    </Link>
  );
}