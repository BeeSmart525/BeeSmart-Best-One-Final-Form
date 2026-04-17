import { useState, useEffect } from "react";
import { useBusinessId } from "@/hooks/use-business-id";
import { supabase } from "@/lib/supabase";
import AppLayout from "@/components/AppLayout";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import NotificationsTab from "@/components/NotificationsTab";
import ConnectCalendarButton from "@/components/ConnectCalendarButton";
import AvailabilitySettings from "@/components/AvailabilitySettings";
import PromotionsTab from "@/components/PromotionsTab";
import WaitlistTab from "@/components/WaitlistTab";
import ComplianceTab from "@/components/ComplianceTab";
import TeamSettings from "@/components/TeamSettings";
import BillingSettings from "@/components/BillingSettings";
import FlaggedContactsPanel from "@/components/FlaggedContactsPanel";

export default function SettingsPage() {
  const businessId = useBusinessId();
  const [userId, setUserId] = useState<string>("");
  const [isOwner, setIsOwner] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) setUserId(user.id);
    });
  }, []);

  useEffect(() => {
    if (!businessId || !userId) return;
    supabase
      .from("businesses")
      .select("owner_id")
      .eq("id", businessId)
      .single()
      .then(({ data }) => setIsOwner(data?.owner_id === userId));
  }, [businessId, userId]);

  if (!businessId) return null;

  return (
    <AppLayout>
      <div className="p-6">
        <h1 className="text-xl font-semibold mb-6">Settings</h1>

        <Tabs defaultValue="notifications">
          <TabsList className="flex-wrap h-auto gap-1 mb-6">
            <TabsTrigger value="notifications">Notifications</TabsTrigger>
            <TabsTrigger value="calendar">Calendar</TabsTrigger>
            <TabsTrigger value="availability">Availability</TabsTrigger>
            <TabsTrigger value="promotions">Promotions</TabsTrigger>
            <TabsTrigger value="waitlist">Waitlist</TabsTrigger>
            <TabsTrigger value="compliance">Compliance</TabsTrigger>
            <TabsTrigger value="flagged">Flagged</TabsTrigger>
            <TabsTrigger value="team">Team</TabsTrigger>
            <TabsTrigger value="billing">Billing</TabsTrigger>
          </TabsList>

          <TabsContent value="notifications">
            <NotificationsTab businessId={businessId} />
          </TabsContent>

          <TabsContent value="calendar">
            <div className="space-y-4 max-w-lg">
              <div>
                <h2 className="text-lg font-semibold">Google Calendar</h2>
                <p className="text-sm text-muted-foreground">
                  Connect your calendar to enable smart rebooking and availability detection.
                </p>
              </div>
              <ConnectCalendarButton businessId={businessId} />
            </div>
          </TabsContent>

          <TabsContent value="availability">
            <AvailabilitySettings businessId={businessId} />
          </TabsContent>

          <TabsContent value="promotions">
            <PromotionsTab businessId={businessId} />
          </TabsContent>

          <TabsContent value="waitlist">
            <WaitlistTab businessId={businessId} />
          </TabsContent>

          <TabsContent value="compliance">
            <ComplianceTab businessId={businessId} />
          </TabsContent>

          <TabsContent value="flagged">
            <FlaggedContactsPanel businessId={businessId} />
          </TabsContent>

          <TabsContent value="team">
            {userId && (
              <TeamSettings
                businessId={businessId}
                currentUserId={userId}
                isOwner={isOwner}
              />
            )}
          </TabsContent>

          <TabsContent value="billing">
            <BillingSettings businessId={businessId} />
          </TabsContent>
        </Tabs>
      </div>
    </AppLayout>
  );
}
