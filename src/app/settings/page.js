import PaydaySetting from "@/components/settings/PaydaySetting";
import DataSettings from "@/components/settings/DataSettings";

export default function SettingsPage() {
  return <div className="space-y-5 sm:space-y-6"><PaydaySetting /><DataSettings /></div>;
}
