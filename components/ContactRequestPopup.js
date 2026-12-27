"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { getPhotoUrl } from "../lib/photos";

export default function ContactRequestPopup() {
  const router = useRouter();
  const pathname = usePathname();
  const [myId, setMyId] = useState(null);
  const [request, setRequest] = useState(null);
  // Requests the user has chosen "Later" on, so the popup doesn't reopen for them.
  const dismissedRef = useRef(new Set());

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMyId(data.user?.id ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setMyId(session?.user?.id ?? null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!myId) {
      setRequest(null);
      return;
    }
    check(myId);
    const timer = setInterval(() => check(myId), 5000);
    return () => clearInterval(timer);
  }, [myId]);

  async function check(me) {
    const { data: rows } = await supabase
      .from("contact_requests")
      .select("requester_id, created_at")
      .eq("target_id", me)
      .eq("status", "pending")
      .order("created_at", { ascending: false });

    const next = (rows || []).find(
      (r) => !dismissedRef.current.has(`${r.requester_id}:${r.created_at}`)
    );
    if (!next) {
      setRequest(null);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, name, photo_path")
      .eq("id", next.requester_id)
      .maybeSingle();

    if (!profile) {
      setRequest(null);
      return;
    }

    const photoUrl = await getPhotoUrl(profile.photo_path);
    setRequest({
      key: `${next.requester_id}:${next.created_at}`,
      id: profile.id,
      name: profile.name,
      photoUrl,
    });
  }

  function dismiss() {
    if (request) dismissedRef.current.add(request.key);
    setRequest(null);
  }

  function respond() {
    const id = request.id;
    dismiss();
    router.push(`/chat/${id}`);
  }

  // On that person's own chat, the contact bar already shows the request.
  if (!request || pathname === `/chat/${request.id}`) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-6">
      <div className="fade-in flex w-full max-w-sm flex-col items-center gap-5 rounded-3xl bg-white p-6 text-center shadow-2xl">
        <p className="brand-text text-2xl font-extrabold">Contact request</p>

        {request.photoUrl ? (
          <img
            src={request.photoUrl}
            alt={request.name}
            className="h-24 w-24 rounded-full object-cover shadow-lg"
          />
        ) : (
          <div className="h-24 w-24 rounded-full bg-pink-100" />
        )}

        <p className="font-semibold" style={{ color: "var(--ink)" }}>
          {request.name} wants to exchange contacts with you.
        </p>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Your contact stays private until you both agree.
        </p>

        <div className="flex w-full flex-col gap-2">
          <button type="button" onClick={respond} className="btn btn-primary">
            Respond now
          </button>
          <button type="button" onClick={dismiss} className="btn btn-ghost">
            Later
          </button>
        </div>
      </div>
    </div>
  );
}