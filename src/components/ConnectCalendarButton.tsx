// lovable-components/ConnectCalendarButton.tsx
// Google Calendar connect button with connected-state indicator

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, Calendar, RefreshCw } from "lucide-react";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

interface Props {
  businessId: string;
}

export default function ConnectCalendarButton({ businessId }: Props) {
  const [integration, setIntegration] = useState<{
    id: string;
    expires_at: string;
    created_at: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!businessId) return;
    fetchIntegration();
  }, [businessId]);

  async function fetchIntegration() {
    setLoading(true);
    const { data } = await supabase
      .from("calendar_integrations")
      .select("id, expires_at, created_at")
      .eq("business_id", businessId)
      .maybeSingle();
    setIntegration(data ?? null);
    setLoading(false);
  }

  async function handleConnect() {
    const { data: { session } } = await supabase.auth.getSession();
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/connect-google-calendar?business_id=${businessId}`;
    // Redirect to Google OAuth
    window.location.href = url + `&access_token=${session?.access_token}`;
  }

  async function handleDisconnect() {
    if (!integration) return;
    await supabase
      .from("calendar_integrations")
      .delete()
      .eq("id", integration.id);
    setIntegration(null);
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground text-sm">
        <RefreshCw className="h-4 w-4 animate-spin" />
        Checking calendar connection…
      </div>
    );
  }

  if (integration) {
    const connectedAt = new Date(integration.created_at).toLocaleDateString("en-CA", {
      year: "numeric", month: "short", day: "numeric",
    });
    const isExpired = integration.expires_at && new Date(integration.expires_at) < new Date();

    return (
      <div className="flex items-center gap-3 p-4 rounded-lg border bg-green-50 border-green-200">
        <CheckCircle className="h-5 w-5 text-green-600 shrink-0" />
        <div className="flex-1">
          <div className="text-sm font-medium text-green-800">Google Calendar connected</div>
          <div className="text-xs text-green-600">Connected {connectedAt}</div>
          {isExpired && (
            <Badge variant="destructive" className="mt-1 text-xs">
              Token expired — please reconnect
            </Badge>
          )}
        </div>
        <div className="flex gap-2">
          {isExpired && (
            <Button size="sm" variant="outline" onClick={handleConnect}>
              Reconnect
            </Button>
          )}
          <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={handleDisconnect}>
            Disconnect
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 p-4 rounded-lg border bg-muted/30">
      <div className="flex items-center gap-2">
        <Calendar className="h-5 w-5 text-muted-foreground" />
        <div>
          <div className="text-sm font-medium">Connect Google Calendar</div>
          <div className="text-xs text-muted-foreground">
            Sync appointments and enable smart rebooking with available slot detection.
          </div>
        </div>
      </div>
      <Button onClick={handleConnect} className="w-fit" size="sm">
        <Calendar className="h-4 w-4 mr-2" />
        Connect Google Calendar
      </Button>
    </div>
  );
}
