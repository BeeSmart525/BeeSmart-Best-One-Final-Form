// lovable-components/ComplianceTab.tsx
// Consent timeline, export, bulk revoke, unsubscribe history

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { Download, ShieldOff, CheckCircle, XCircle } from "lucide-react";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

interface Contact {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  casl_consent: boolean;
  unsubscribed: boolean;
}

interface ConsentRecord {
  id: string;
  consent_given: boolean;
  method: string;
  ip_address: string;
  consent_channel: string;
  notes: string;
  created_at: string;
}

interface Props {
  businessId: string;
}

export default function ComplianceTab({ businessId }: Props) {
  const [contacts, setContacts]         = useState<Contact[]>([]);
  const [selected, setSelected]         = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery]   = useState("");
  const [selectedContact, setSelectedContact] = useState<string | null>(null);
  const [consentHistory, setConsentHistory]   = useState<ConsentRecord[]>([]);
  const [exporting, setExporting]       = useState<string | null>(null);
  const [revoking, setRevoking]         = useState(false);

  useEffect(() => { fetchContacts(); }, [businessId, searchQuery]);

  useEffect(() => {
    if (selectedContact) fetchConsentHistory(selectedContact);
  }, [selectedContact]);

  async function fetchContacts() {
    let q = supabase
      .from("contacts")
      .select("id, first_name, last_name, email, phone, casl_consent, unsubscribed")
      .eq("business_id", businessId)
      .order("first_name")
      .limit(100);

    if (searchQuery) {
      q = q.or(`first_name.ilike.%${searchQuery}%,last_name.ilike.%${searchQuery}%,email.ilike.%${searchQuery}%`);
    }

    const { data } = await q;
    setContacts(data ?? []);
  }

  async function fetchConsentHistory(contactId: string) {
    const { data } = await supabase
      .from("consent_provenance")
      .select("*")
      .eq("contact_id", contactId)
      .order("created_at");
    setConsentHistory(data ?? []);
  }

  async function exportContact(contactId: string) {
    setExporting(contactId);
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/export-contact-compliance`,
      {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
        body:    JSON.stringify({ contact_id: contactId }),
      }
    );
    setExporting(null);

    if (!res.ok) {
      toast({ title: "Export failed", variant: "destructive" });
      return;
    }

    const data = await res.json();
    const contact = contacts.find((c) => c.id === contactId);
    const filename = `compliance_${contact?.last_name ?? contactId}_${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  async function bulkRevoke() {
    if (selected.size === 0) return;
    setRevoking(true);

    const { error } = await supabase
      .from("contacts")
      .update({ casl_consent: false, unsubscribed: true })
      .in("id", Array.from(selected));

    setRevoking(false);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }

    toast({ title: `Revoked consent for ${selected.size} contacts` });
    setSelected(new Set());
    fetchContacts();
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selected.size === contacts.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(contacts.map((c) => c.id)));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Compliance Centre</h2>
        <p className="text-sm text-muted-foreground">
          Manage consent records, export data, and handle unsubscribes in compliance with CASL.
        </p>
      </div>

      {/* Bulk revoke banner */}
      {selected.size > 0 && (
        <div className="flex items-center gap-3 p-3 rounded-lg border border-destructive/30 bg-destructive/5">
          <ShieldOff className="h-4 w-4 text-destructive" />
          <span className="text-sm flex-1">
            <strong>{selected.size}</strong> contact{selected.size !== 1 ? "s" : ""} selected
          </span>
          <Button
            size="sm"
            variant="destructive"
            onClick={bulkRevoke}
            disabled={revoking}
          >
            {revoking ? "Revoking…" : "Revoke Consent"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Contact list */}
        <div className="lg:col-span-2 space-y-3">
          <Input
            placeholder="Search contacts…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          <div className="rounded-lg border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-3 py-2 w-8">
                    <Checkbox
                      checked={selected.size === contacts.length && contacts.length > 0}
                      onCheckedChange={toggleAll}
                    />
                  </th>
                  <th className="px-3 py-2 text-left">Name</th>
                  <th className="px-3 py-2 text-center">CASL</th>
                  <th className="px-3 py-2 text-center">Status</th>
                  <th className="px-3 py-2 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {contacts.map((c) => (
                  <tr
                    key={c.id}
                    className={`hover:bg-muted/20 cursor-pointer ${selectedContact === c.id ? "bg-primary/5" : ""}`}
                    onClick={() => setSelectedContact(c.id)}
                  >
                    <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selected.has(c.id)}
                        onCheckedChange={() => toggleSelect(c.id)}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium">{c.first_name} {c.last_name}</div>
                      <div className="text-xs text-muted-foreground">{c.email ?? c.phone}</div>
                    </td>
                    <td className="px-3 py-2 text-center">
                      {c.casl_consent
                        ? <CheckCircle className="h-4 w-4 text-green-600 mx-auto" />
                        : <XCircle className="h-4 w-4 text-gray-300 mx-auto" />}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {c.unsubscribed
                        ? <Badge variant="secondary" className="text-xs">Unsub</Badge>
                        : <Badge variant="outline" className="text-xs">Active</Badge>}
                    </td>
                    <td className="px-3 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => exportContact(c.id)}
                        disabled={exporting === c.id}
                      >
                        <Download className="h-3 w-3 mr-1" />
                        {exporting === c.id ? "…" : "Export"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Consent timeline panel */}
        <div className="space-y-3">
          {selectedContact ? (
            <>
              <h3 className="text-sm font-semibold">Consent Timeline</h3>
              {consentHistory.length === 0 ? (
                <p className="text-xs text-muted-foreground">No consent records found.</p>
              ) : (
                <div className="space-y-2">
                  {consentHistory.map((r) => (
                    <div key={r.id} className="p-3 rounded-lg border text-xs space-y-1">
                      <div className="flex items-center gap-2">
                        {r.consent_given
                          ? <CheckCircle className="h-3 w-3 text-green-600" />
                          : <XCircle className="h-3 w-3 text-red-500" />}
                        <span className="font-medium capitalize">{r.method.replace("_", " ")}</span>
                        <span className="text-muted-foreground ml-auto">
                          {new Date(r.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="text-muted-foreground">Channel: {r.consent_channel}</div>
                      {r.ip_address && (
                        <div className="text-muted-foreground">IP: {r.ip_address}</div>
                      )}
                      {r.notes && <div className="text-muted-foreground">{r.notes}</div>}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="text-sm text-muted-foreground pt-4">
              Select a contact to view their consent timeline.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
