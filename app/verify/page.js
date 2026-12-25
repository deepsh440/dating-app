"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

const MATCH_THRESHOLD = 0.5;
const BLINK_FRACTION = 0.85;

let faceapi = null;

function fastOptions() {
  return new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.3 });
}

function accurateOptions() {
  return new faceapi.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.3 });
}

function eyeRatio(eye) {
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  return (d(eye[1], eye[5]) + d(eye[2], eye[4])) / (2 * d(eye[0], eye[3]));
}

async function measureEar(video) {
  const result = await faceapi
    .detectSingleFace(video, fastOptions())
    .withFaceLandmarks(true);
  if (!result) return null;
  const pts = result.landmarks.positions;
  return (eyeRatio(pts.slice(36, 42)) + eyeRatio(pts.slice(42, 48))) / 2;
}

function Shell({ title, children }) {
  return (
    <main className="fade-in mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 p-6">
      <div className="card flex w-full flex-col items-center gap-5 text-center">
        <h1 className="brand-text text-3xl font-extrabold">{title}</h1>
        {children}
      </div>
    </main>
  );
}

export default function VerifyPage() {
  const videoRef = useRef(null);
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("Loading face models...");
  const [user, setUser] = useState(null);
  const [profileDescriptor, setProfileDescriptor] = useState(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    async function init() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setStatus("noUser");
        return;
      }
      setUser(userData.user);

      const { data: profile } = await supabase
        .from("profiles")
        .select("photo_path, verified")
        .eq("id", userData.user.id)
        .maybeSingle();

      if (!profile || !profile.photo_path) {
        setStatus("noPhoto");
        return;
      }
      if (profile.verified) {
        setStatus("alreadyVerified");
        return;
      }

      faceapi = await import("@vladmandic/face-api");
      await faceapi.nets.tinyFaceDetector.loadFromUri("/models");
      await faceapi.nets.faceLandmark68TinyNet.loadFromUri("/models");
      await faceapi.nets.faceRecognitionNet.loadFromUri("/models");

      const { data: signed } = await supabase.storage
        .from("profile-photos")
        .createSignedUrl(profile.photo_path, 300);

      const img = await faceapi.fetchImage(signed.signedUrl);
      const result = await faceapi
        .detectSingleFace(img, accurateOptions())
        .withFaceLandmarks(true)
        .withFaceDescriptor();

      if (!result) {
        setStatus("error");
        setMessage("No clear face in your profile photo. Upload a clearer photo on the profile page first.");
        return;
      }

      setProfileDescriptor(result.descriptor);
      setStatus("ready");
      setMessage("Press Start, then follow the instructions on screen.");
    }
    init();
  }, []);

  async function runVerification(video) {
    setMessage("Look straight at the camera...");
    const openSamples = [];
    const calibrateEnd = Date.now() + 2000;
    while (Date.now() < calibrateEnd) {
      const ear = await measureEar(video);
      if (ear !== null) openSamples.push(ear);
    }

    if (openSamples.length < 5) {
      setMessage("Face not clear. Improve the light and try again.");
      return;
    }

    const openEar = openSamples.reduce((a, b) => a + b, 0) / openSamples.length;
    const closedThreshold = openEar * BLINK_FRACTION;

    setMessage("Now blink once.");
    const blinkEnd = Date.now() + 10000;
    let sawClosed = false;
    let blinked = false;

    while (Date.now() < blinkEnd && !blinked) {
      const ear = await measureEar(video);
      if (ear !== null) {
        if (ear < closedThreshold) sawClosed = true;
        else if (sawClosed) blinked = true;
      }
    }

    if (!blinked) {
      setMessage("No blink detected. Press Start and try again.");
      return;
    }

    setMessage("Checking your face...");
    const live = await faceapi
      .detectSingleFace(video, accurateOptions())
      .withFaceLandmarks(true)
      .withFaceDescriptor();

    if (!live) {
      setMessage("Face not clear. Improve the light and try again.");
      return;
    }

    const distance = faceapi.euclideanDistance(live.descriptor, profileDescriptor);
    if (distance > MATCH_THRESHOLD) {
      setMessage("Your face doesn't match your profile photo. Try better light, or update your profile photo.");
      return;
    }

    const { error } = await supabase.rpc("mark_verified");

    if (error) {
      setMessage("Error: " + error.message);
    } else {
      setStatus("done");
    }
  }

  async function startCamera() {
    setRunning(true);
    setMessage("Starting camera...");

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true });
    } catch {
      setRunning(false);
      setMessage("Camera access was blocked. Allow camera permission and try again.");
      return;
    }

    videoRef.current.srcObject = stream;
    await videoRef.current.play();
    await runVerification(videoRef.current);

    stream.getTracks().forEach((t) => t.stop());
    setRunning(false);
  }

  if (status === "loading") {
    return <Shell title="Verify it's you"><p>{message}</p></Shell>;
  }

  if (status === "noUser") {
    return (
      <Shell title="Verify it's you">
        <p>You need to sign up first.</p>
        <Link href="/signup" className="btn btn-primary">Go to signup</Link>
      </Shell>
    );
  }

  if (status === "noPhoto") {
    return (
      <Shell title="Verify it's you">
        <p>Upload a profile photo first.</p>
        <Link href="/profile" className="btn btn-primary">Go to profile</Link>
      </Shell>
    );
  }

  if (status === "alreadyVerified") {
    return (
      <Shell title="You're verified ✓">
        <p>Your profile has a verified badge. You can browse, like, and chat.</p>
        <Link href="/browse" className="btn btn-primary">Start browsing</Link>
      </Shell>
    );
  }

  if (status === "done") {
    return (
      <Shell title="You're verified ✓">
        <p>Your face matched your profile photo, so your profile now has a verified badge.</p>
        <Link href="/browse" className="btn btn-primary">Start browsing</Link>
      </Shell>
    );
  }

  return (
    <Shell title="Verify it's you">
      <p className="text-sm" style={{ color: "var(--muted)" }}>
        We compare your live face with your profile photo, then ask you to blink.
      </p>

      <video
        ref={videoRef}
        muted
        playsInline
        className="w-full rounded-2xl bg-black"
      />

      <button
        onClick={startCamera}
        disabled={!profileDescriptor || running}
        className="btn btn-primary"
      >
        Start verification
      </button>

      <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
        {message}
      </p>
    </Shell>
  );
}