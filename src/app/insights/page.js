import FinancialInsights from "@/components/finance/FinancialInsights";
import WeeklyRecap from "@/components/finance/WeeklyRecap";

export default function InsightsPage() {
  return <div className="space-y-5 sm:space-y-6"><WeeklyRecap /><FinancialInsights /></div>;
}
