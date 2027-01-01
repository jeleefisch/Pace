"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useRouter } from "next/navigation";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { routeItems, pageDescriptions } from "./navigation";
import PageHeader from "./PageHeader";
import Sidebar from "./Sidebar";
import BottomNav from "./BottomNav";
import { usePaceData } from "@/components/data/PaceDataProvider";
import CelebrationBurst from "@/components/ui/CelebrationBurst";
import AchievementToast from "@/components/ui/AchievementToast";

const focusableSelector = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';
const mobileQuery = "(max-width: 1023px)";
const swipeDistance = 52;
const drawerTransitionDuration = 250;

function isSwipeIgnoredTarget(target) {
  if (!(target instanceof Element)) return true;
  if (target.closest("dialog:not(#pace-mobile-navigation), [role='dialog']:not(#pace-mobile-navigation), input, textarea, select, [contenteditable='true'], [data-swipe-ignore]")) return true;

  let element = target;
  while (element && element !== document.body) {
    const style = window.getComputedStyle(element);
    if ((style.overflowX === "auto" || style.overflowX === "scroll") && element.scrollWidth > element.clientWidth + 1) return true;
    element = element.parentElement;
  }
  return false;
}

export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const drawer = useRef(null);
  const trigger = useRef(null);
  const previousOverflow = useRef("");
  const drawerClosing = useRef(false);
  const drawerCloseTimer = useRef(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerClosingState, setDrawerClosingState] = useState(false);
  const { celebrationEvent, clearCelebration } = usePaceData();
  const currentPage = routeItems.find((item) => item.href === pathname) ?? routeItems[0];
  const description = pageDescriptions[pathname] ?? pageDescriptions["/"];

  const closeDrawer = useCallback(() => {
    if (!drawer.current?.open || drawerClosing.current) return;
    setDrawerOpen(false);
    drawerClosing.current = true;
    setDrawerClosingState(true);
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : drawerTransitionDuration;
    drawerCloseTimer.current = window.setTimeout(() => drawer.current?.close(), duration);
  }, []);
  const openDrawer = useCallback(() => {
    if (drawerCloseTimer.current) window.clearTimeout(drawerCloseTimer.current);
    drawerClosing.current = false;
    setDrawerClosingState(false);
    trigger.current = document.activeElement;
    previousOverflow.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!drawer.current?.open) drawer.current?.showModal();
    setDrawerOpen(true);
    requestAnimationFrame(() => drawer.current?.querySelector(focusableSelector)?.focus());
  }, []);

  useEffect(() => {
    if (drawer.current?.open) drawer.current.close();
  }, [pathname]);

  useEffect(() => {
    const root = document.documentElement;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches || !("IntersectionObserver" in window)) return undefined;

    const targets = [...document.querySelectorAll("main section, main [data-pace-card]")];
    if (!targets.length) return undefined;

    root.classList.add("pace-scroll-animations");
    try {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("pace-scroll-revealed");
          observer.unobserve(entry.target);
        });
      }, { threshold: 0.1, rootMargin: "0px 0px -8%" });
      targets.forEach((target) => {
        target.classList.add("pace-scroll-reveal");
        observer.observe(target);
      });
      return () => {
        observer.disconnect();
        root.classList.remove("pace-scroll-animations");
        targets.forEach((target) => target.classList.remove("pace-scroll-reveal", "pace-scroll-revealed"));
      };
    } catch {
      root.classList.remove("pace-scroll-animations");
      targets.forEach((target) => target.classList.remove("pace-scroll-reveal", "pace-scroll-revealed"));
      return undefined;
    }
  }, [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches && drawer.current?.open) closeDrawer(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [closeDrawer]);

  useEffect(() => () => { document.body.style.overflow = previousOverflow.current; }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let active = true;
    let listener;
    App.addListener("backButton", () => {
      if (drawer.current?.open) {
        closeDrawer();
        return;
      }
      const popup = document.querySelector("[role='dialog']:not(dialog), [data-pace-picker]:popover-open, [data-pace-picker][data-fallback-open]");
      if (popup) {
        if (popup.matches("[popover]")) popup.hidePopover?.();
        else popup.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }
      const dialogs = [...document.querySelectorAll("dialog[open]")];
      const openDialog = dialogs[dialogs.length - 1];
      if (openDialog) {
        openDialog.close();
        return;
      }
      if (pathname !== "/") {
        if (window.history.length > 1) router.back();
        else router.replace("/");
        return;
      }
      App.exitApp();
    }).then((handle) => {
      if (active) listener = handle;
      else handle.remove();
    });
    return () => {
      active = false;
      listener?.remove();
    };
  }, [closeDrawer, pathname, router]);

  useEffect(() => {
    const phone = window.matchMedia(mobileQuery);
    const touchStart = { current: null };
    const onTouchStart = (event) => {
      if (!phone.matches || event.touches.length !== 1 || isSwipeIgnoredTarget(event.target)) {
        touchStart.current = null;
        return;
      }
      const [touch] = event.touches;
      touchStart.current = { x: touch.clientX, y: touch.clientY };
    };
    const onTouchEnd = (event) => {
      if (!phone.matches || !touchStart.current || event.changedTouches.length !== 1) return;
      const [touch] = event.changedTouches;
      const deltaX = touch.clientX - touchStart.current.x;
      const deltaY = touch.clientY - touchStart.current.y;
      touchStart.current = null;
      if (Math.abs(deltaX) < swipeDistance || Math.abs(deltaX) <= Math.abs(deltaY) * 1.25) return;
      if (deltaX > 0 && !drawer.current?.open) openDrawer();
      if (deltaX < 0 && drawer.current?.open) closeDrawer();
    };
    const onTouchCancel = () => { touchStart.current = null; };
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("touchcancel", onTouchCancel, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [closeDrawer, openDrawer]);

  function trapDrawerTab(event) {
    if (event.key === "Escape") { event.preventDefault(); closeDrawer(); return; }
    if (event.key !== "Tab") return;
    const focusable = [...(drawer.current?.querySelectorAll(focusableSelector) ?? [])];
    if (!focusable.length) { event.preventDefault(); return; }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  return <div className="min-h-screen bg-workspace bg-pace-canvas pt-[env(safe-area-inset-top)] text-ink">
    <Sidebar />
    <div className="min-h-screen lg:pl-[14.5rem]">
      <PageHeader title={currentPage.label} description={description} onOpenNavigation={openDrawer} navigationExpanded={drawerOpen} navigationTriggerRef={trigger} />
      <main className="mx-auto w-full max-w-[1410px] px-5 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-8 lg:pb-[calc(2.5rem+env(safe-area-inset-bottom))] xl:px-10 motion-safe:animate-pace-page">{children}</main>
    </div>
    <BottomNav />
    <dialog ref={drawer} id="pace-mobile-navigation" data-pace-dialog="" data-drawer-closing={drawerClosingState ? "" : undefined} aria-label="Workspace navigation" aria-modal="true" onKeyDown={trapDrawerTab} onClick={(event) => { if (event.target === drawer.current) closeDrawer(); }} onClose={() => { if (drawerCloseTimer.current) window.clearTimeout(drawerCloseTimer.current); drawerCloseTimer.current = null; drawerClosing.current = false; setDrawerClosingState(false); document.body.style.overflow = previousOverflow.current; setDrawerOpen(false); trigger.current?.focus(); }} className="fixed inset-y-0 left-0 m-0 h-dvh max-h-dvh w-[min(19rem,calc(100%-2rem))] max-w-none overflow-y-auto border-r border-line bg-paper bg-pace-pearl p-0 text-ink shadow-lift [--pace-dialog-from:-14px_0] backdrop:bg-ink/40 lg:hidden">
      <Sidebar mobile onNavigate={closeDrawer} />
    </dialog>
    <CelebrationBurst event={celebrationEvent} onDone={clearCelebration} />
    <AchievementToast event={celebrationEvent} onDismiss={clearCelebration} />
  </div>;
}
