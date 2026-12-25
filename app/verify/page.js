"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
let faceapi;
import { supabase } from "../../lib/supabase";

const MATCH_THRESHOLD = 0.5; // lower = stricter
const BLINK_FRACTION = 0.85; // eye counts as closed below 75% of your open-eye level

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

export default function VerifyPage() {
  const videoRef = useRef(null);
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("Loading face models...");
  const [user, setUser] = useState(null);
  const [profileDescriptor, setProfileDescriptor] = useState(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    async function init() { faceapi = await import("@vladmandic/face-api");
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
    // Step 1: measure the open-eye level while the user looks at the camera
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
    console.log("open EAR:", openEar.toFixed(3), "closed threshold:", closedThreshold.toFixed(3));

    // Step 2: wait for one blink (eyes close, then open again)
    setMessage("Now blink once.");
    const blinkEnd = Date.now() + 10000;
    let sawClosed = false;
    let blinked = false;

    while (Date.now() < blinkEnd && !blinked) {
      const ear = await measureEar(video);
      if (ear !== null) {
        console.log("blink ear", ear.toFixed(3)); if (ear < closedThreshold) sawClosed = true;
        else if (sawClosed) blinked = true;
      }
    }

    if (!blinked) {
      setMessage("No blink detected. Press Start and try again.");
      return;
    }

    // Step 3: compare the live face with the profile photo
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

    const { error } = await supabase
      .from("profiles")
      .update({ verified: true })
      .eq("id", user.id);

    if (error) {
      setMessage("Error: " + error.message);
    } else {
      setStatus("done");
      setMessage("Verified! Your profile is now marked as verified.");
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
    return <main className="p-8">{message}</main>;
  }

  if (status === "noUser") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
        <p>You need to sign up first.</p>
        <Link href="/signup" className="underline">Go to signup</Link>
      </main>
    );
  }

  if (status === "noPhoto") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
        <p>Upload a profile photo first.</p>
        <Link href="/profile" className="underline">Go to profile</Link>
      </main>
    );
  }

  if (status === "alreadyVerified") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
        <p>Your profile is already verified.</p>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold">Verify it's you</h1>
      <video ref={videoRef} muted playsInline className="w-full max-w-sm rounded bg-black" />
      <button
        onClick={startCamera}
        disabled={!profileDescriptor || running || status === "done"}
        className="rounded bg-black p-2 text-white disabled:opacity-50"
      >
        Start verification
      </button>
      <p className="max-w-sm text-center">{message}</p>
    </main>
  );
}