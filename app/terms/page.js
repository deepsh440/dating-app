import Link from "next/link";

export const metadata = {
  title: "Terms and Privacy",
};

const SECTIONS = [
  {
    title: "Who can use the app",
    text: "You must be 18 or older. You must give accurate information and use one account for yourself.",
  },
  {
    title: "Verification",
    text: "Verification uses a live selfie check that compares your face with your profile photo. Right now the check runs in a test environment, so it does not yet confirm real identity.",
  },
  {
    title: "What we collect",
    text: "Your email, profile details, photos, likes, messages, reports and blocks. Your contact details are stored privately and shared only after both of you accept a contact exchange.",
  },
  {
    title: "What we don't do",
    text: "We don't sell your data, we don't show your contact details on your profile, and we don't allow contact details to be sent in chat.",
  },
  {
    title: "Staying safe",
    text: "Only message people you have matched with. Report or block anyone who makes you uncomfortable, and don't share money or personal documents.",
  },
  {
    title: "Your choices",
    text: "You can pause your profile, change your details, or delete your account at any time from the Profile page. Deletion removes your profile, photos, likes, messages and blocks.",
  },
  {
    title: "Changes",
    text: "We may update these terms. Continuing to use the app means you accept the current version.",
  },
];

export default function TermsPage() {
  return (
    <main className="fade-in mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 p-6">
      <h1 className="section-title">Terms and Privacy</h1>
      <p className="text-center text-sm" style={{ color: "var(--muted)" }}>
        Last updated 26 December 2026. This is a student project, not a production service.
      </p>

      {SECTIONS.map((s) => (
        <section key={s.title} className="card flex flex-col gap-2">
          <h2 className="text-lg font-bold" style={{ color: "var(--ink)" }}>{s.title}</h2>
          <p style={{ color: "var(--muted)" }}>{s.text}</p>
        </section>
      ))}

      <p className="text-center text-sm">
        <Link href="/signup" className="underline">Back to sign up</Link>
      </p>
    </main>
  );
}