"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function WelcomePage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/start");
  }, [router]);

  return <main className="p-8 text-center">Loading...</main>;
}