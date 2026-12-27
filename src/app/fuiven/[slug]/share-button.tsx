"use client";

import { useState } from "react";
import { Message } from "@/components/form";

export function ShareButton({ title }: { title: string }) {
  const [message, setMessage] = useState("");

  async function share() {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
      } else {
        await navigator.clipboard.writeText(url);
        setMessage("Link gekopieerd.");
      }
    } catch (error) {
      // Closing the share menu also lands here.
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage("Delen lukt niet. Kopieer de link uit de adresbalk.");
    }
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={share} className="button w-full">
        Deel deze fuif
      </button>
      {message && <Message>{message}</Message>}
    </div>
  );
}
