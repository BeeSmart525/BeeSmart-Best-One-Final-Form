import { useBusinessId } from "@/hooks/use-business-id";
import { useNavigate } from "react-router-dom";
import { useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import FlaggedContactsPanel from "@/components/FlaggedContactsPanel";
import AnalyticsDashboard from "@/components/AnalyticsDashboard";

export default function DashboardPage() {
  const businessId = useBusinessId();
  const navigate   = useNavigate();

  useEffect(() => {
    if (businessId === null) {
      // Give it a moment to load from localStorage / fetch
      const t = setTimeout(() => {
        const stored = localStorage.getItem("bee_business_id");
        if (!stored) navigate("/onboarding");
      }, 1000);
      return () => clearTimeout(t);
    }
  }, [businessId, navigate]);

  if (!businessId) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );
  }

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        <FlaggedContactsPanel businessId={businessId} showBanner />
        <AnalyticsDashboard businessId={businessId} />
      </div>
    </AppLayout>
  );
}
