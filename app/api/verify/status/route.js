import { createClient } from "@supabase/supabase-js";

export async function POST(request) {
  const header = request.headers.get("authorization") || "";
  const token = header.replace("Bearer ", "").trim();
  if (!token) {
    return Response.json({ error: "Not signed in" }, { status: 401 });
  }

  const userClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    }
  );

  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) {
    return Response.json({ error: "Not signed in" }, { status: 401 });
  }
  const user = userData.user;

  // Find the most recent session this user started.
  const { data: session } = await userClient
    .from("verification_sessions")
    .select("session_id")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!session) {
    return Response.json({ status: "none", message: "Start a verification first." });
  }

  // Ask Didit for the decision on that session.
  const response = await fetch(
    `https://verification.didit.me/v3/session/${session.session_id}/decision/`,
    { headers: { "x-api-key": process.env.DIDIT_API_KEY } }
  );

  if (!response.ok) {
    return Response.json({ status: "unknown", message: "Didit could not return the result yet." });
  }

  const decision = await response.json();
  const status = decision.status;

  if (status === "Approved") {
    // The server uses the secret key, so only it can set the verified flag.
    const admin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SECRET_KEY,
      { auth: { persistSession: false } }
    );
    const { error } = await admin
      .from("profiles")
      .update({ verified: true })
      .eq("id", user.id);

    if (error) {
      return Response.json({ status, message: "Error: " + error.message }, { status: 500 });
    }
    return Response.json({ status, verified: true });
  }

  return Response.json({ status, verified: false });
}