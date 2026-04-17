// lovable-components/WaitlistTab.tsx
// Waitlist management: drag-to-reorder, status badges, manual notify, add form

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { GripVertical, Bell, Plus } from "lucide-react";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

const STATUS_CONFIG = {
  waiting:  { label: "Waiting",  className: "bg-gray-100 text-gray-700" },
  notified: { label: "Notified", className: "bg-yellow-100 text-yellow-700" },
  claimed:  { label: "Claimed",  className: "bg-green-100 text-green-700" },
  expired:  { label: "Expired",  className: "bg-red-100 text-red-700" },
};

interface WaitlistEntry {
  id: string;
  contact_id: string;
  service_name: string;
  preferred_date: string;
  priority: number;
  status: keyof typeof STATUS_CONFIG;
  contacts?: { first_name: string; last_name: string; phone: string };
}

interface Contact {
  id: string;
  first_name: string;
  last_name: string;
}

interface Props {
  businessId: string;
}

export default function WaitlistTab({ businessId }: Props) {
  const [entries, setEntries]       = useState<WaitlistEntry[]>([]);
  const [contacts, setContacts]     = useState<Contact[]>([]);
  const [dragId, setDragId]         = useState<string | null>(null);
  const [notifying, setNotifying]   = useState<string | null>(null);
  const [showAdd, setShowAdd]       = useState(false);
  const [addForm, setAddForm]       = useState({
    contact_id: "", service_name: "", preferred_date: "",
  });

  useEffect(() => {
    fetchEntries();
    fetchContacts();
  }, [businessId]);

  async function fetchEntries() {
    const { data } = await supabase
      .from("waitlist_entries")
      .select("*, contacts(first_name, last_name, phone)")
      .eq("business_id", businessId)
      .order("priority")
      .order("created_at");
    setEntries(data ?? []);
  }

  async function fetchContacts() {
    const { data } = await supabase
      .from("contacts")
      .select("id, first_name, last_name")
      .eq("business_id", businessId)
      .order("first_name")
      .limit(100);
    setContacts(data ?? []);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("waitlist_entries").insert({
      business_id:    businessId,
      contact_id:     addForm.contact_id,
      service_name:   addForm.service_name,
      preferred_date: addForm.preferred_date,
      priority:       entries.length,
      status:         "waiting",
    });

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }

    toast({ title: "Added to waitlist" });
    setAddForm({ contact_id: "", service_name: "", preferred_date: "" });
    setShowAdd(false);
    fetchEntries();
  }

  async function notifyEntry(entry: WaitlistEntry) {
    setNotifying(entry.id);
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/notify-waitlist`, {
      method:  "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
      body:    JSON.stringify({
        business_id:       businessId,
        service_name:      entry.service_name,
        start_time:        new Date(entry.preferred_date).toISOString(),
        waitlist_entry_id: entry.id,
      }),
    });
    const result = await res.json();
    setNotifying(null);

    if (result.notified) {
      toast({ title: "Notification sent!", description: `Claim link sent to client` });
    } else {
      toast({ title: "Not sent", description: result.reason ?? result.errors?.[0], variant: "destructive" });
    }
    fetchEntries();
  }

  // Drag-to-reorder (basic HTML5 DnD)
  function onDragStart(id: string) { setDragId(id); }

  async function onDrop(targetId: string) {
    if (!dragId || dragId === targetId) return;

    const reordered = [...entries];
    const fromIdx   = reordered.findIndex((e) => e.id === dragId);
    const toIdx     = reordered.findIndex((e) => e.id === targetId);
    const [moved]   = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);

    const updated = reordered.map((e, i) => ({ ...e, priority: i }));
    setEntries(updated);
    setDragId(null);

    // Persist priorities
    await Promise.all(
      updated.map((e) =>
        supabase.from("waitlist_entries").update({ priority: e.priority }).eq("id", e.id)
      )
    );
  }

  // Group by service
  const grouped: Record<string, WaitlistEntry[]> = {};
  for (const e of entries) {
    if (!grouped[e.service_name]) grouped[e.service_name] = [];
    grouped[e.service_name].push(e);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Waitlist</h2>
          <p className="text-sm text-muted-foreground">
            Clients waiting for an opening. Drag to reorder priority.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowAdd(!showAdd)}>
          <Plus className="h-4 w-4 mr-2" />
          Add to Waitlist
        </Button>
      </div>

      {/* Add form */}
      {showAdd && (
        <form onSubmit={handleAdd} className="p-4 rounded-lg border space-y-3 bg-muted/20">
          <Label className="font-semibold">Add to Waitlist</Label>
          <div className="grid grid-cols-3 gap-3">
            <select
              className="border rounded-md px-3 py-2 text-sm"
              value={addForm.contact_id}
              onChange={(e) => setAddForm((f) => ({ ...f, contact_id: e.target.value }))}
              required
            >
              <option value="">Select contact…</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
              ))}
            </select>
            <Input
              placeholder="Service name"
              value={addForm.service_name}
              onChange={(e) => setAddForm((f) => ({ ...f, service_name: e.target.value }))}
              required
            />
            <Input
              type="date"
              value={addForm.preferred_date}
              onChange={(e) => setAddForm((f) => ({ ...f, preferred_date: e.target.value }))}
              required
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm">Add</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
          </div>
        </form>
      )}

      {/* Grouped entries */}
      {Object.keys(grouped).length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          No clients on the waitlist yet.
        </div>
      ) : (
        Object.entries(grouped).map(([service, serviceEntries]) => (
          <div key={service} className="space-y-2">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              {service}
            </h3>
            <div className="space-y-1">
              {serviceEntries.map((entry) => {
                const cfg = STATUS_CONFIG[entry.status];
                return (
                  <div
                    key={entry.id}
                    draggable
                    onDragStart={() => onDragStart(entry.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => onDrop(entry.id)}
                    className="flex items-center gap-3 p-3 rounded-lg border bg-white hover:shadow-sm cursor-grab active:cursor-grabbing"
                  >
                    <GripVertical className="h-4 w-4 text-muted-foreground shrink-0" />
                    <div className="text-sm font-medium w-5 text-muted-foreground shrink-0">
                      #{entry.priority + 1}
                    </div>
                    <div className="flex-1">
                      <div className="font-medium text-sm">
                        {entry.contacts?.first_name} {entry.contacts?.last_name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Preferred: {new Date(entry.preferred_date).toLocaleDateString()}
                        {entry.contacts?.phone && ` · ${entry.contacts.phone}`}
                      </div>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${cfg.className}`}>
                      {cfg.label}
                    </span>
                    {entry.status === "waiting" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => notifyEntry(entry)}
                        disabled={notifying === entry.id}
                      >
                        <Bell className="h-3 w-3 mr-1" />
                        {notifying === entry.id ? "Sending…" : "Notify"}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
