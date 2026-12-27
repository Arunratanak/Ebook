"use client";

import { useSyncExternalStore } from "react";
import { useAllNotes } from "../lib/notes";
import { readStored, writeStored } from "../lib/storage";

const DISMISSED_KEY = "folio:install-dismissed";
const ASK_AGAIN_AFTER = 30 * 24 * 60 * 60 * 1000;

// Chrome, Edge and Samsung Internet. Safari and Firefox do not have it.
type InstallEvent = Event & { prompt(): Promise<unknown> };

type Platform = "ios" | "prompt" | null;

let installEvent: InstallEvent | null = null;
const listeners = new Set<() => void>();

function setInstallEvent(event: InstallEvent | null) {
  installEvent = event;
  listeners.forEach((listener) => listener());
}

const isTouchScreen = () => window.matchMedia("(pointer: coarse)").matches;

// Listens as soon as this file loads, because the event may come early.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Computers keep the install button in the browser's own address bar.
    if (!isTouchScreen()) return;
    event.preventDefault();
    setInstallEvent(event as InstallEvent);
  });
  window.addEventListener("appinstalled", () => setInstallEvent(null));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getPlatform(): Platform {
  const isInstalled =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (isInstalled) return null;
  if (installEvent) return "prompt";
  // iPads say they are Macs, but Macs have no touch screen.
  const isApple =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return isApple ? "ios" : null;
}

/** Which way of installing to show, if any. */
function getOffer(): Platform {
  if (Date.now() - Number(readStored(DISMISSED_KEY) ?? 0) < ASK_AGAIN_AFTER) return null;
  return getPlatform();
}

/** Offers to install Folio as an app, on phones and tablets. */
export default function InstallPrompt() {
  const offer = useSyncExternalStore(subscribe, getOffer, () => null);
  const notes = useAllNotes();
  if (!offer) return null;

  const dismiss = () => {
    writeStored(DISMISSED_KEY, String(Date.now()));
    listeners.forEach((listener) => listener());
  };
  const install = async () => {
    const event = installEvent;
    // Each event can only be used once.
    setInstallEvent(null);
    await event?.prompt();
  };

  return (
    <aside className="install" aria-label="Install Folio">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={48} height={48} className="install__icon" />
      <div className="install__text">
        <strong>Install Folio</strong>
        {offer === "prompt" ? (
          <p>Open it from your home screen, like an app.</p>
        ) : (
          <>
            <p>
              Tap{" "}
              <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M5 6H3v9h10V6h-2M8 10V1M5 4l3-3 3 3" />
              </svg>{" "}
              Share, then “Add to Home Screen”.
            </p>
            {!!notes?.length && <p>The app starts empty, so save a backup of your notes on the profile page first.</p>}
          </>
        )}
      </div>
      {offer === "prompt" && (
        <button type="button" className="primary-button install__button" onClick={() => void install()}>
          Install
        </button>
      )}
      <button type="button" className="reader__nav" aria-label="Not now" onClick={dismiss}>
        ×
      </button>
    </aside>
  );
}
