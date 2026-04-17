// lovable-components/FlaggedContactsPanel.tsx
// List of flagged (no-show) contacts + reinstate button + dashboard alert banner

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertTriangle, CheckCircle, UserX } from "lucide-react";
import { toast } from "@/hooks/use-toast";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

interface FlaggedContact {
  id: string;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  no_show_count: number;
  flagged: boolean;
  suppressed_reminders: boolean;
}

interface Props {
  businessId: string;
  showBanner?: boolean; // show alert at top of dashboard
}

export default function FlaggedContactsPanel({ businessId, showBanner = false }: Props) {
  const [contacts, setContacts]   = useState<FlaggedContact[]>([]);
  const [loading, setLoading]     = useState(true);
  const [reinstating, setReinstating] = useState<string | null>(null);

  useEffect(() => {
    if (!businessId) return;
    fetchFlaggedContacts();
  }, [businessId]);

  async function fetchFlaggedContacts() {
    setLoading(true);
    const { data } = await supabase
      .from("contacts")
      .select("id, first_name, last_name, phone, email, no_show_count, flagged, suppressed_reminders")
      .eq("business_id", businessId)
      .eq("flagged", true)
      .order("no_show_count", { ascending: false });
    setContacts(data ?? []);
    setLoading(false);
  }

  async function reinstate(contactId: string) {
    setReinstating(contactId);

    const { error } = await supabase
      .from("contacts")
      .update({
        flagged:               false,
        suppressed_reminders:  false,
        no_show_count:         0,
      })
      .eq("id", contactId);

    setReinstating(null);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }

    toast({ title: "Contact reinstated", description: "Reminders will resume for this contact." });
    setContacts((prev) => prev.filter((c) => c.id !== contactId));
  }

  if (loading) return null;

  return (
    <div className="space-y-4">
      {/* Dashboard banner */}
      {showBanner && contacts.length > 0 && (
        <Alert className="border-amber-200 bg-amber-50">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <AlertDescription className="text-amber-800">
            You have <strong>{contacts.length}</strong> flagged contact{contacts.length !== 1 ? "s" : ""} with{" "}
            3+ no-shows. Reminders are suppressed until you reinstate them.
          </AlertDescription>
        </Alert>
      )}

      {/* Panel header */}
      <div className="flex items-center gap-2">
        <UserX className="h-5 w-5 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Flagged Contacts</h2>
        {contacts.length > 0 && (
          <Badge variant="destructive" className="ml-1">{contacts.length}</Badge>
        )}
      </div>

      {contacts.length === 0 ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
          <CheckCircle className="h-4 w-4 text-green-500" />
          No flagged contacts — great work!
        </div>
      ) : (
        <div className="space-y-2">
          {contacts.map((contact) => (
            <div
              key={contact.id}
              className="flex items-center gap-3 p-3 rounded-lg border border-red-100 bg-red-50/30"
            >
              <div className="flex-1">
                <div className="font-medium text-sm">
                  {contact.first_name} {contact.last_name}
                </div>
                <div className="text-xs text-muted-foreground">
                  {contact.phone ?? contact.email ?? "No contact info"}
                </div>
              </div>

              <div className="text-sm text-center">
                <div className="font-bold text-destructive">{contact.no_show_count}</div>
                <div className="text-xs text-muted-foreground">no-shows</div>
              </div>

              {contact.suppressed_reminders && (
                <Badge variant="outline" className="text-xs border-amber-400 text-amber-700">
                  Reminders off
                </Badge>
              )}

              <Button
                size="sm"
                variant="outline"
                onClick={() => reinstate(contact.id)}
                disabled={reinstating === contact.id}
              >
                {reinstating === contact.id ? "…" : "Reinstate"}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
