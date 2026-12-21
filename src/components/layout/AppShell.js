"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { navigationItems, pageDescriptions } from "./navigation";
import PageHeader from "./PageHeader";
import Sidebar from "./Sidebar";

export default function AppShell({ children }) {
  const pathname = usePathname();
  const drawer = useRef(null);
  const currentPage = navigationItems.find((item) => item.href === pathname) ?? navigationItems[0];
  const description = pageDescriptions[pathname] ?? pageDescriptions["/"];

  useEffect(() => {
    drawer.current?.close();
  }, [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) drawer.current?.close();
    };

    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <div className="min-h-screen bg-workspace text-ink">
      <Sidebar />
      <div className="min-h-screen lg:pl-[14.5rem]">
        <PageHeader
          title={currentPage.label}
          description={description}
          onOpenNavigation={() => drawer.current?.showModal()}
        />
        <main className="mx-auto w-full max-w-[1410px] px-5 pb-10 sm:px-8 xl:px-10">
          {children}
        </main>
      </div>
      <dialog
        ref={drawer}
        data-pace-dialog=""
        aria-label="Workspace navigation"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-dvh w-[min(19rem,calc(100%-2rem))] max-w-none overflow-y-auto border-r border-line bg-paper p-0 text-ink [--pace-dialog-from:-10px_0] backdrop:bg-ink/40 lg:hidden"
      >
        <Sidebar mobile onNavigate={() => drawer.current?.close()} />
      </dialog>
    </div>
  );
}
