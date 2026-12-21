import {
  ChartNoAxesCombined,
  ClipboardList,
  Gift,
  PiggyBank,
  Settings,
  Smartphone,
  Wallet,
} from "lucide-react";

export const navigationItems = [
  { label: "Dashboard", href: "/", icon: ChartNoAxesCombined },
  { label: "Work Log", href: "/work-log", icon: ClipboardList },
  { label: "Pondo", href: "/payroll", icon: Wallet },
  { label: "13th Month", href: "/thirteenth-month", icon: Gift },
  { label: "Savings", href: "/savings", icon: PiggyBank },
  { label: "iPhone", href: "/installments", icon: Smartphone },
  { label: "Settings", href: "/settings", icon: Settings },
];

export const pageDescriptions = {
  "/": "Here’s a little overview of your money and work.",
  "/work-log": "Keep track of your hours and the shifts you’ve completed.",
  "/payroll": "An overview of your salary and upcoming payouts.",
  "/thirteenth-month": "Keep an eye on your 13th month pay.",
  "/savings": "Follow your progress toward your savings goals.",
  "/installments": "Track your iPhone savings and installment progress.",
  "/settings": "Make PB Tracker feel like yours.",
};
