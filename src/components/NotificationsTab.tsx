// lovable-components/NotificationsTab.tsx
// Settings tab: 6 notification types × 2 channels (SMS/email) toggle grid

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

const NOTIFICATION_TYPES = [
  { key: "appointment_confirmation", label: "Appointment Confirmation", description: "Sent immediately when appointment is booked" },
  { key: "reminder_24h",             label: "24-Hour Reminder",         description: "Sent 24 hours before appointment" },
  { key: "reminder_2h",              label: "2-Hour Reminder",          description: "Sent 2 hours before appointment" },
  { key: "no_show_recovery",         label: "No-Show Recovery",         description: "Sent after a missed appointment" },
  { key: "review_request",           label: "Review Request",           description: "Sent 1 hour after appointment" },
  { key: "rebooking_prompt",         label: "Rebooking Prompt",         description: "Sent 3 days after completed appointment" },
];

interface SettingRow {
  id?: string;
  business_id: string;
  notification_type: string;
  channel: string;
  enabled: boolean;
}

interface Props {
  businessId: string;
  testContactId?: string;
}

export default function NotificationsTab({ businessId, testContactId }: Props) {
  const [settings, setSettings]   = useState<Record<string, Record<string, boolean>>>({});
  const [loading, setLoading]     = useState(true);
  const [sending, setSending]     = useState<string | null>(null);

  useEffect(() => {
    if (!businessId) return;
    fetchSettings();
  }, [businessId]);

  async function fetchSettings() {
    setLoading(true);
    const { data } = await supabase
      .from("notification_settings")
      .select("*")
      .eq("business_id", businessId);

    const map: Record<string, Record<string, boolean>> = {};
    for (const t of NOTIFICATION_TYPES) {
      map[t.key] = { sms: true, email: true }; // default ON
    }
    for (const row of data ?? []) {
      if (!map[row.notification_type]) map[row.notification_type] = {};
      map[row.notification_type][row.channel] = row.enabled;
    }
    setSettings(map);
    setLoading(false);
  }

  async function toggle(type: string, channel: string, value: boolean) {
    // Optimistic update
    setSettings((prev) => ({
      ...prev,
      [type]: { ...prev[type], [channel]: value },
    }));

    const { error } = await supabase
      .from("notification_settings")
      .upsert(
        { business_id: businessId, notification_type: type, channel, enabled: value },
        { onConflict: "business_id,notification_type,channel" }
      );

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      // Revert
      setSettings((prev) => ({
        ...prev,
        [type]: { ...prev[type], [channel]: !value },
      }));
    }
  }

  async function sendTest(type: string, channel: string) {
    if (!testContactId) {
      toast({ title: "No test contact", description: "Select a contact first", variant: "destructive" });
      return;
    }

    const key = `${type}:${channel}`;
    setSending(key);

    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-notifications`, {
      method:  "POST",
      headers: {
        "Content-Type":  "application/json",
        Authorization:   `Bearer ${session?.access_token}`,
      },
      body: JSON.stringify({
        notification_type: type,
        business_id:       businessId,
        contact_id:        testContactId,
        force:             true,
      }),
    });

    const result = await res.json();
    setSending(null);

    if (res.ok) {
      toast({ title: "Test sent!", description: `${type} via ${channel}` });
    } else {
      toast({ title: "Send failed", description: result.error ?? "Unknown error", variant: "destructive" });
    }
  }

  if (loading) {
    return <div className="p-6 text-muted-foreground">Loading notification settings…</div>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Notification Settings</h2>
        <p className="text-sm text-muted-foreground">
          Toggle which messages are sent automatically. All automations are on by default.
        </p>
      </div>

      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Notification Type</th>
              <th className="px-4 py-3 text-center font-medium w-24">SMS</th>
              <th className="px-4 py-3 text-center font-medium w-24">Email</th>
              <th className="px-4 py-3 text-center font-medium w-40">Test</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {NOTIFICATION_TYPES.map((t) => (
              <tr key={t.key} className="hover:bg-muted/20">
                <td className="px-4 py-3">
                  <div className="font-medium">{t.label}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{t.description}</div>
                </td>
                <td className="px-4 py-3 text-center">
                  <Switch
                    checked={settings[t.key]?.sms ?? true}
                    onCheckedChange={(v) => toggle(t.key, "sms", v)}
                  />
                </td>
                <td className="px-4 py-3 text-center">
                  <Switch
                    checked={settings[t.key]?.email ?? true}
                    onCheckedChange={(v) => toggle(t.key, "email", v)}
                  />
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1 justify-center">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => sendTest(t.key, "sms")}
                      disabled={sending === `${t.key}:sms`}
                    >
                      {sending === `${t.key}:sms` ? "…" : "SMS"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => sendTest(t.key, "email")}
                      disabled={sending === `${t.key}:email`}
                    >
                      {sending === `${t.key}:email` ? "…" : "Email"}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
