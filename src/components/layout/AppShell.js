"use client";

import { usePathname } from "next/navigation";
import { navigationItems, pageDescriptions } from "./navigation";
import BottomNav from "./BottomNav";
import PageHeader from "./PageHeader";
import Sidebar from "./Sidebar";

export default function AppShell({ children }) {
  const pathname = usePathname();
  const currentPage = navigationItems.find((item) => item.href === pathname) ?? navigationItems[0];
  const description = pageDescriptions[pathname] ?? pageDescriptions["/"];

  return (
    <div className="min-h-screen">
      <Sidebar />
      <div className="min-h-screen lg:pl-64">
        <PageHeader title={currentPage.label} description={description} />
        <main className="mx-auto w-full max-w-[1440px] px-5 py-6 pb-24 sm:px-8 sm:py-8 sm:pb-28 lg:px-10 lg:pb-10">
          {children}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
