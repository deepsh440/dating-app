import { createClient } from "@supabase/supabase-js";

export async function POST(request) {
  const header = request.headers.get("authorization") || "";
  const token = header.replace("Bearer ", "").trim();
  if (!token) {
    return Response.json({ error: "Not signed in" }, { status: 401 });
  }

  // Act as the signed-in user, so the database rules apply to them.
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    }
  );

  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) {
    return Response.json({ error: "Not signed in" }, { status: 401 });
  }
  const user = userData.user;

  const { data: profile } = await supabase
    .from("profiles")
    .select("photo_path, verified")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.photo_path) {
    return Response.json({ error: "Add a profile photo first." }, { status: 400 });
  }
  if (profile.verified) {
    return Response.json({ error: "Your profile is already verified." }, { status: 400 });
  }

  const { data: file, error: downloadError } = await supabase.storage
    .from("profile-photos")
    .download(profile.photo_path);

  if (downloadError || !file) {
    return Response.json({ error: "Could not load your profile photo." }, { status: 500 });
  }

  const portraitImage = Buffer.from(await file.arrayBuffer()).toString("base64");

  const response = await fetch("https://verification.didit.me/v3/session/", {
    method: "POST",
    headers: {
      "x-api-key": process.env.DIDIT_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      workflow_id: process.env.DIDIT_WORKFLOW_ID,
      vendor_data: user.id, callback: new URL(request.url).origin + "/verify", callback_method: "both",
      portrait_image: portraitImage,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    const reason = data.detail || data.message || JSON.stringify(data);
    return Response.json({ error: "Didit: " + reason }, { status: 502 });
  }

  const sessionId = data.session_id || data.id;
  const url = data.url || data.verification_url || null;

  // Remember which user this session belongs to.
  const { error: saveError } = await supabase
    .from("verification_sessions")
    .insert({ session_id: sessionId, user_id: user.id });

  if (saveError && saveError.code !== "23505") {
    return Response.json({ error: "Could not save session: " + saveError.message }, { status: 500 });
  }

  return Response.json({ url, sessionId });
}