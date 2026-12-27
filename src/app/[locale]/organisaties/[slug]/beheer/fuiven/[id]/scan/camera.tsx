"use client";

import jsQR from "jsqr";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Message } from "@/components/form";

const SAME_CODE_MS = 3000; // a code must be out of view for this long before it counts as a new scan

type Problem = "insecure" | "NotAllowedError" | "NotFoundError" | "other";

/** Calls onCode once for each code that comes into view; after false the same code may be tried again. */
export function Camera({ onCode }: { onCode: (code: string) => Promise<boolean> }) {
  const t = useTranslations("scan");
  const problems = useTranslations("cameraProblems");
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<Problem>();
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
        const { name } = error as Error;
        const isKnown = name === "insecure" || name === "NotAllowedError" || name === "NotFoundError";
        if (!stopped) setProblem(isKnown ? name : "other");
        return;
      }
      if (stopped || !video.current) return stream.getTracks().forEach((track) => track.stop());
      setProblem(undefined);
      stream.getVideoTracks()[0].onended = () => setProblem("other");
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
        aria-label={t("camera")}
        className={`aspect-square w-full rounded-lg border-2 border-ink bg-ink object-cover ${problem ? "hidden" : ""}`}
      />
      {problem && (
        <>
          <Message error>{problems(problem)}</Message>
          <button className="button" onClick={() => setAttempt((n) => n + 1)}>
            {t("retryCamera")}
          </button>
        </>
      )}
    </div>
  );
}
