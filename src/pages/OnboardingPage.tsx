import { useNavigate } from "react-router-dom";
import OnboardingWizard from "@/components/OnboardingWizard";

export default function OnboardingPage() {
  const navigate = useNavigate();

  return (
    <OnboardingWizard
      onComplete={() => navigate("/dashboard")}
    />
  );
}
