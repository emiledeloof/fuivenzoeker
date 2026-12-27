"use client";

import jsQR from "jsqr";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Message } from "@/components/form";

const SAME_CODE_MS = 3000; // a code must be out of view for this long before it counts as a new scan

const problems: Record<string, string> = {
  insecure: "De camera werkt enkel via een beveiligde verbinding (https). Open deze pagina via https, of zoek de gast op naam.",
  NotAllowedError:
    "Je browser mag de camera niet gebruiken. Sta de camera toe in de instellingen van je browser en probeer opnieuw, of zoek de gast op naam.",
  NotFoundError: "We vinden geen camera op dit toestel. Zoek de gast op naam.",
  other: "De camera werkt niet. Misschien gebruikt een andere app ze. Probeer opnieuw, of zoek de gast op naam.",
};

/** Calls onCode once for each code that comes into view; after false the same code may be tried again. */
export function Camera({ onCode }: { onCode: (code: string) => Promise<boolean> }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const handleCode = useEffectEvent(onCode);

  useEffect(() => {
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    const lastSeen = new Map<string, number>();
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;

    async function readFrame() {
      const element = video.current;
      if (!element?.videoWidth) return;
      const scale = Math.min(1, 640 / Math.max(element.videoWidth, element.videoHeight));
      const width = Math.round(element.videoWidth * scale);
      const height = Math.round(element.videoHeight * scale);
      Object.assign(context.canvas, { width, height });
      context.drawImage(element, 0, 0, width, height);
      const pixels = context.getImageData(0, 0, width, height).data;
      const code = jsQR(pixels, width, height, { inversionAttempts: "dontInvert" })?.data;
      if (!code) return;
      const isNew = Date.now() - (lastSeen.get(code) ?? 0) > SAME_CODE_MS;
      lastSeen.set(code, Date.now());
      if (isNew && !(await handleCode(code))) lastSeen.delete(code);
    }

    async function start() {
      try {
        // Browsers leave mediaDevices out on an insecure page.
        if (!navigator.mediaDevices) throw { name: "insecure" };
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      } catch (error) {
        if (!stopped) setProblem(problems[(error as Error).name] ?? problems.other);
        return;
      }
      if (stopped || !video.current) return stream.getTracks().forEach((track) => track.stop());
      setProblem(undefined);
      stream.getVideoTracks()[0].onended = () => setProblem(problems.other);
      video.current.srcObject = stream;
      timer = setInterval(readFrame, 150);
    }

    start();
    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [attempt]);

  return (
    <div className="space-y-3">
      <video
        ref={video}
        autoPlay
        muted
        playsInline
        aria-label="Beeld van de camera"
        className={`aspect-square w-full rounded-lg border-2 border-ink bg-ink object-cover ${problem ? "hidden" : ""}`}
      />
      {problem && (
        <>
          <Message error>{problem}</Message>
          <button className="button" onClick={() => setAttempt((n) => n + 1)}>
            Camera opnieuw proberen
          </button>
        </>
      )}
    </div>
  );
}
