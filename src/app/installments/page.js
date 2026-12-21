import IPhoneFinancingManager from "@/components/finance/IPhoneFinancingManager";
import SavingsGoalManager from "@/components/finance/SavingsGoalManager";

export default function InstallmentsPage() {
  return <div className="space-y-6">
    <IPhoneFinancingManager />
    <SavingsGoalManager iphoneOnly />
  </div>;
}
