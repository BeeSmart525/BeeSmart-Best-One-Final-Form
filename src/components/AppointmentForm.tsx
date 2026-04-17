// lovable-components/AppointmentForm.tsx
// Create/edit appointment form

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

interface Contact {
  id: string;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
}

interface Appointment {
  id?: string;
  contact_id: string;
  service_name: string;
  start_time: string;
  end_time: string;
  provider_id?: string;
}

interface Props {
  businessId: string;
  appointmentId?: string; // if set, edit mode
  onSaved?: (appointment: Appointment) => void;
  onCancel?: () => void;
}

export default function AppointmentForm({ businessId, appointmentId, onSaved, onCancel }: Props) {
  const [contacts, setContacts]       = useState<Contact[]>([]);
  const [contactSearch, setContactSearch] = useState("");
  const [form, setForm]               = useState<Appointment>({
    contact_id:   "",
    service_name: "",
    start_time:   "",
    end_time:     "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchContacts();
    if (appointmentId) fetchAppointment();
  }, [businessId, appointmentId]);

  async function fetchContacts() {
    let q = supabase
      .from("contacts")
      .select("id, first_name, last_name, phone, email")
      .eq("business_id", businessId)
      .order("first_name")
      .limit(100);

    if (contactSearch) {
      q = q.or(
        `first_name.ilike.%${contactSearch}%,last_name.ilike.%${contactSearch}%,phone.ilike.%${contactSearch}%`
      );
    }
    const { data } = await q;
    setContacts(data ?? []);
  }

  async function fetchAppointment() {
    if (!appointmentId) return;
    const { data } = await supabase
      .from("appointments")
      .select("*")
      .eq("id", appointmentId)
      .single();
    if (data) setForm(data);
  }

  useEffect(() => {
    const t = setTimeout(fetchContacts, 300);
    return () => clearTimeout(t);
  }, [contactSearch]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.contact_id || !form.service_name || !form.start_time || !form.end_time) {
      toast({ title: "Missing fields", description: "All required fields must be filled", variant: "destructive" });
      return;
    }

    setSaving(true);

    const payload = {
      business_id:  businessId,
      contact_id:   form.contact_id,
      service_name: form.service_name,
      start_time:   new Date(form.start_time).toISOString(),
      end_time:     new Date(form.end_time).toISOString(),
      provider_id:  form.provider_id ?? null,
      status:       "scheduled",
    };

    const { data, error } = appointmentId
      ? await supabase.from("appointments").update(payload).eq("id", appointmentId).select().single()
      : await supabase.from("appointments").insert(payload).select().single();

    setSaving(false);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }

    toast({
      title: appointmentId ? "Appointment updated" : "Appointment created",
      description: "Confirmation notification will be sent within 2 minutes.",
    });

    onSaved?.(data);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Contact selector */}
      <div className="space-y-2">
        <Label>Contact *</Label>
        <Input
          placeholder="Search by name or phone…"
          value={contactSearch}
          onChange={(e) => setContactSearch(e.target.value)}
        />
        {contacts.length > 0 && (
          <div className="border rounded-md max-h-40 overflow-y-auto divide-y">
            {contacts.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`w-full text-left px-3 py-2 text-sm hover:bg-muted transition-colors ${
                  form.contact_id === c.id ? "bg-primary/10 font-medium" : ""
                }`}
                onClick={() => {
                  setForm((f) => ({ ...f, contact_id: c.id }));
                  setContactSearch(`${c.first_name} ${c.last_name}`);
                  setContacts([]);
                }}
              >
                <span className="font-medium">{c.first_name} {c.last_name}</span>
                {c.phone && <span className="text-muted-foreground ml-2">{c.phone}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Service name */}
      <div className="space-y-2">
        <Label htmlFor="service_name">Service Name *</Label>
        <Input
          id="service_name"
          placeholder="e.g. Haircut, Consultation"
          value={form.service_name}
          onChange={(e) => setForm((f) => ({ ...f, service_name: e.target.value }))}
          required
        />
      </div>

      {/* Date/time */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="start_time">Start Time *</Label>
          <Input
            id="start_time"
            type="datetime-local"
            value={form.start_time ? form.start_time.slice(0, 16) : ""}
            onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="end_time">End Time *</Label>
          <Input
            id="end_time"
            type="datetime-local"
            value={form.end_time ? form.end_time.slice(0, 16) : ""}
            onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))}
            required
          />
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={saving} className="flex-1">
          {saving ? "Saving…" : appointmentId ? "Update Appointment" : "Create Appointment"}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>

      {!appointmentId && (
        <p className="text-xs text-muted-foreground text-center">
          A confirmation message will be sent automatically within 2 minutes.
        </p>
      )}
    </form>
  );
}
