import { useBusinessId } from "@/hooks/use-business-id";
import AppLayout from "@/components/AppLayout";
import AnalyticsDashboard from "@/components/AnalyticsDashboard";

export default function AnalyticsPage() {
  const businessId = useBusinessId();
  if (!businessId) return null;

  return (
    <AppLayout>
      <div className="p-6">
        <AnalyticsDashboard businessId={businessId} />
      </div>
    </AppLayout>
  );
}
