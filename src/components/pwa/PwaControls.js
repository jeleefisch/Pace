"use client";

import { useEffect, useRef, useState } from "react";
import { Download, RefreshCw, X } from "lucide-react";
import { Capacitor } from "@capacitor/core";

const DISMISSED_KEY = "pace-pwa-install-dismissed-v1";
const INSTALLED_KEY = "pace-pwa-installed-v1";

function readFlag(key) {
  try { return window.localStorage.getItem(key) === "yes"; } catch { return false; }
}

function writeFlag(key) {
  try { window.localStorage.setItem(key, "yes"); } catch { /* Installation remains optional if storage is blocked. */ }
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function isIOS() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export default function PwaControls() {
  const [installMode, setInstallMode] = useState("");
  const [iosHelpOpen, setIosHelpOpen] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const promptEvent = useRef(null);
  const registration = useRef(null);
  const reloadAfterUpdate = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || Capacitor.isNativePlatform() || !window.isSecureContext || !("serviceWorker" in navigator)) return undefined;

    let active = true;
    const alreadyInstalled = isStandalone() || readFlag(INSTALLED_KEY);
    const dismissed = readFlag(DISMISSED_KEY);
    // Detect the installed-platform state after hydration so browser-only APIs stay out of server rendering.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!alreadyInstalled && !dismissed && isIOS()) setInstallMode("ios");

    const onBeforeInstallPrompt = (event) => {
      event.preventDefault();
      promptEvent.current = event;
      if (!alreadyInstalled && !readFlag(DISMISSED_KEY)) setInstallMode("prompt");
    };
    const onInstalled = () => {
      writeFlag(INSTALLED_KEY);
      setInstallMode("");
      setIosHelpOpen(false);
    };
    const onControllerChange = () => {
      if (reloadAfterUpdate.current) window.location.reload();
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then((registered) => {
      if (!active) return;
      registration.current = registered;
      if (registered.waiting && navigator.serviceWorker.controller) setUpdateReady(true);
      registered.addEventListener("updatefound", () => {
        const worker = registered.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) setUpdateReady(true);
        });
      });
      registered.update().catch(() => {});
    }).catch(() => {
      // PWA enhancements must not interfere with normal online use or local storage.
    });

    return () => {
      active = false;
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  async function install() {
    if (installMode === "ios") {
      setIosHelpOpen((open) => !open);
      return;
    }
    if (!promptEvent.current) return;
    const prompt = promptEvent.current;
    promptEvent.current = null;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    setInstallMode("");
    if (choice.outcome === "dismissed") writeFlag(DISMISSED_KEY);
    else writeFlag(INSTALLED_KEY);
  }

  function dismissInstall() {
    writeFlag(DISMISSED_KEY);
    setInstallMode("");
    setIosHelpOpen(false);
  }

  function applyUpdate() {
    const waiting = registration.current?.waiting;
    if (!waiting) return;
    reloadAfterUpdate.current = true;
    waiting.postMessage({ type: "PACE_SKIP_WAITING" });
  }

  return <>
    {installMode && <div className="relative flex items-center gap-0.5">
      <button type="button" onClick={install} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-purple-deep transition-colors hover:bg-tint sm:min-h-11 sm:px-3.5 sm:text-sm"><Download aria-hidden="true" size={15} />Install</button>
      {iosHelpOpen && <div role="status" className="absolute right-0 top-[calc(100%+0.65rem)] z-50 w-[min(19rem,calc(100vw-2rem))] rounded-panel border border-line bg-surface p-4 text-sm leading-5 text-ink shadow-lift"><p>In Safari, tap Share, then choose <strong>Add to Home Screen</strong> to install Pace.</p><button type="button" onClick={dismissInstall} className="mt-3 min-h-9 rounded-full border border-line px-3 text-xs font-bold text-purple-deep hover:bg-tint">Dismiss</button></div>}
      {!iosHelpOpen && <button type="button" onClick={dismissInstall} aria-label="Dismiss install option" className="grid size-8 place-items-center rounded-full text-muted hover:bg-tint"><X aria-hidden="true" size={14} /></button>}
    </div>}
    {updateReady && <div role="status" className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[70] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-panel border border-line bg-surface px-4 py-3 text-sm text-ink shadow-lift sm:right-6"><span className="min-w-0 flex-1">A Pace update is ready.</span><button type="button" onClick={applyUpdate} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 text-xs font-bold text-white hover:bg-purple-deep"><RefreshCw aria-hidden="true" size={14} />Reload</button><button type="button" aria-label="Dismiss update notice" onClick={() => setUpdateReady(false)} className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-muted hover:bg-tint"><X aria-hidden="true" size={15} /></button></div>}
  </>;
}
