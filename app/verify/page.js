"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

const MATCH_THRESHOLD = 0.5;
const EYE_CLOSED_FRACTION = 0.85;
const HEAD_TURN = 0.08;

let faceapi = null;

function liveOptions() {
  return new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.2 });
}

function accurateOptions() {
  return new faceapi.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.3 });
}

function average(list) {
  return list.reduce((a, b) => a + b, 0) / list.length;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// Reads eye openness and head direction from one video frame.
async function readFace(video) {
  const result = await faceapi.detectSingleFace(video, liveOptions()).withFaceLandmarks(true);
  if (!result) return null;

  const pts = result.landmarks.positions;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const eyeRatio = (eye) =>
    (dist(eye[1], eye[5]) + dist(eye[2], eye[4])) / (2 * dist(eye[0], eye[3]));
  const ear = (eyeRatio(pts.slice(36, 42)) + eyeRatio(pts.slice(42, 48))) / 2;

  const jawLeft = pts[0];
  const jawRight = pts[16];
  const nose = pts[30];
  const width = jawRight.x - jawLeft.x;
  const yaw = width ? (nose.x - (jawLeft.x + jawRight.x) / 2) / width : 0;

  return { ear, yaw };
}

// Waits until the camera shows a face, up to a time limit.
async function waitForFace(video, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const f = await readFace(video);
    if (f) return true;
    await sleep(150);
  }
  return false;
}

// Passes if the eyes stay closed for about 1.5 seconds.
async function checkEyesHeldClosed(video, threshold) {
  const end = Date.now() + 10000;
  let closedSince = null;

  while (Date.now() < end) {
    const f = await readFace(video);
    if (!f) continue;

    if (f.ear < threshold) {
      if (closedSince === null) closedSince = Date.now();
      if (Date.now() - closedSince >= 1500) return true;
    } else {
      closedSince = null;
    }
  }
  return false;
}

// Passes if the head turns clearly to one side and then to the other.
async function checkHeadTurn(video, centerYaw) {
  const end = Date.now() + 10000;
  let turnedOne = false;
  let turnedOther = false;

  while (Date.now() < end && !(turnedOne && turnedOther)) {
    const f = await readFace(video);
    if (!f) continue;

    const delta = f.yaw - centerYaw;
    if (delta < -HEAD_TURN) turnedOne = true;
    if (delta > HEAD_TURN) turnedOther = true;
  }
  return turnedOne && turnedOther;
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
    setMessage("Looking for your face...");
    const found = await waitForFace(video, 8000);
    if (!found) {
      setMessage("We can't see your face yet. Move closer, improve the light, and keep your face in the middle of the preview.");
      return;
    }

    setMessage("Face found. Look straight at the camera for 2 seconds...");
    const ears = [];
    const yaws = [];
    const calStart = Date.now();
    while (ears.length < 5 && Date.now() - calStart < 6000) {
      const f = await readFace(video);
      if (f) {
        ears.push(f.ear);
        yaws.push(f.yaw);
      }
      await sleep(100);
    }

    if (ears.length < 3) {
      setMessage("Face not clear. Improve the light, keep your face in the middle of the preview, and try again.");
      return;
    }

    const openEar = average(ears);
    const centerYaw = average(yaws);
    const closedThreshold = openEar * EYE_CLOSED_FRACTION;

    setMessage("Close your eyes and hold them closed for 2 seconds.");
    let passed = await checkEyesHeldClosed(video, closedThreshold);

    if (!passed) {
      setMessage("Now turn your head slowly to the left, then to the right.");
      passed = await checkHeadTurn(video, centerYaw);
    }

    if (!passed) {
      setMessage("We couldn't complete the check. Keep your face well lit and in the frame, then press Start again.");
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
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      });
    } catch {
      setRunning(false);
      setMessage("Camera access was blocked. Allow camera permission and try again.");
      return;
    }

    videoRef.current.srcObject = stream;
    await videoRef.current.play();
    await sleep(800);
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
        Sit in good light and keep your face in the middle of the preview. Then press Start.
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