import { ClipboardList } from "lucide-react";
import PlaceholderPage from "@/components/ui/PlaceholderPage";

export default function WorkLogPage() {
  return (
    <PlaceholderPage
      description="Your work shifts and hours will be easy to review here."
      icon={ClipboardList}
      label="Work Log"
    />
  );
}
