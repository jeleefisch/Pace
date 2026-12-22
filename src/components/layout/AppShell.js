"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { routeItems, pageDescriptions } from "./navigation";
import PageHeader from "./PageHeader";
import Sidebar from "./Sidebar";
import { usePaceData } from "@/components/data/PaceDataProvider";
import CelebrationBurst from "@/components/ui/CelebrationBurst";

const focusableSelector = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function AppShell({ children }) {
  const pathname = usePathname();
  const drawer = useRef(null);
  const trigger = useRef(null);
  const previousOverflow = useRef("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { celebrationEvent, clearCelebration } = usePaceData();
  const currentPage = routeItems.find((item) => item.href === pathname) ?? routeItems[0];
  const description = pageDescriptions[pathname] ?? pageDescriptions["/"];

  const closeDrawer = useCallback(() => {
    if (drawer.current?.open) drawer.current.close();
    document.body.style.overflow = previousOverflow.current;
    setDrawerOpen(false);
    trigger.current?.focus();
  }, []);
  const openDrawer = useCallback(() => {
    trigger.current = document.activeElement;
    previousOverflow.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawer.current?.showModal();
    setDrawerOpen(true);
    requestAnimationFrame(() => drawer.current?.querySelector(focusableSelector)?.focus());
  }, []);

  useEffect(() => {
    if (drawer.current?.open) drawer.current.close();
  }, [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches && drawer.current?.open) closeDrawer(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [closeDrawer]);

  useEffect(() => () => { document.body.style.overflow = previousOverflow.current; }, []);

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

  return <div className="min-h-screen bg-workspace bg-pace-canvas text-ink">
    <Sidebar />
    <div className="min-h-screen lg:pl-[14.5rem]">
      <PageHeader title={currentPage.label} description={description} onOpenNavigation={openDrawer} navigationExpanded={drawerOpen} navigationTriggerRef={trigger} />
      <main className="mx-auto w-full max-w-[1410px] px-5 pb-10 sm:px-8 xl:px-10 motion-safe:animate-pace-page">{children}</main>
    </div>
    <dialog ref={drawer} id="pace-mobile-navigation" data-pace-dialog="" aria-label="Workspace navigation" aria-modal="true" onKeyDown={trapDrawerTab} onClick={(event) => { if (event.target === drawer.current) closeDrawer(); }} onClose={() => { document.body.style.overflow = previousOverflow.current; setDrawerOpen(false); trigger.current?.focus(); }} className="fixed inset-y-0 left-0 m-0 h-dvh max-h-dvh w-[min(19rem,calc(100%-2rem))] max-w-none overflow-y-auto border-r border-line bg-paper bg-pace-pearl p-0 text-ink shadow-lift [--pace-dialog-from:-14px_0] backdrop:bg-ink/40 lg:hidden">
      <Sidebar mobile onNavigate={closeDrawer} />
    </dialog>
    <CelebrationBurst event={celebrationEvent} onDone={clearCelebration} />
  </div>;
}
