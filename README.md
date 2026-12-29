# Dating App

A verified dating app built with Next.js, Supabase and Vercel. It focuses on trust and intent: every profile passes a selfie check, contact details are shared only with consent, and matches can plan a date together step by step.

**Live app:** https://dating-app-flax-rho.vercel.app

## Features

- Signup with consent, email confirmation, and onboarding in five steps, plus optional profile prompts
- Browse with a transparent match score and a "Why you match" breakdown
- Likes with a daily limit, a 10-second undo, and match detection
- Chat with typing indicators, online status and read receipts
- Consent-based contact exchange: each person adds a 10-digit mobile number, and both are revealed only after both accept
- Date planning: private interest and intent, then a step-by-step plan led by the first sender, with ideas, a place from Google Maps, and agreement before the plan is shared
- Safety tools: unmatch, report and block (72-hour hide), and three-step account deletion
- Light and dark themes, and a forgot-password flow

## Tech stack

Next.js (App Router), Tailwind CSS, Supabase (Postgres, Auth, Storage, row-level security and database functions), Didit (selfie verification), and Vercel (hosting).

## Running locally

1. Clone the repository and run `npm install`.
2. Create a file named `.env.local` in the project folder, with these variables and your own values. Never commit this file.
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SECRET_KEY` (used only on the server)
   - `DIDIT_API_KEY` and `DIDIT_WORKFLOW_ID` (Didit sandbox)
   - `ANTHROPIC_API_KEY` (optional; without it, the app uses built-in date ideas)
3. Run `npm run dev` and open http://localhost:3000.

## Notes

- The selfie check currently runs in Didit's sandbox, so it does not yet verify real faces. A live check is planned.
- The database tables, policies and functions are set up in Supabase. Their SQL is not yet included in this repository.
- Demo accounts for review are shared separately, not in this repository.

## Project structure

- `app/`: pages and API routes
- `components/`: shared UI, including chat, contact exchange and popups
- `lib/`: Supabase client, match score and photo helpers