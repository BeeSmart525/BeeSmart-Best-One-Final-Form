// lovable-components/PublicBookingPage.tsx
// Public booking page — no auth required, fetched by business slug

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { CheckCircle, Calendar, Clock } from "lucide-react";

const SUPABASE_URL  = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;

interface AvailabilityRule {
  day_of_week: number;
  open_time:   string;
  close_time:  string;
  is_closed:   boolean;
}

interface ServiceDuration {
  service_name:     string;
  duration_minutes: number;
}

interface Business {
  id:       string;
  name:     string;
  timezone: string;
}

interface TimeSlot {
  label:    string;
  datetime: string;
}

export default function PublicBookingPage() {
  // Slug from URL: /book/:slug
  const slug = window.location.pathname.split("/").pop() ?? "";

  const [business, setBusiness]   = useState<Business | null>(null);
  const [services, setServices]   = useState<ServiceDuration[]>([]);
  const [rules, setRules]         = useState<AvailabilityRule[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);

  // Form state
  const [selectedService, setSelectedService] = useState("");
  const [selectedDate, setSelectedDate]       = useState("");
  const [selectedSlot, setSelectedSlot]       = useState("");
  const [slots, setSlots]                     = useState<TimeSlot[]>([]);
  const [form, setForm] = useState({
    first_name: "", last_name: "", phone: "", email: "", casl_consent: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference]  = useState<string | null>(null);

  useEffect(() => {
    if (!slug) { setError("Invalid booking link."); setLoading(false); return; }
    fetchBusiness();
  }, [slug]);

  async function fetchBusiness() {
    // Fetch via Supabase REST API (anon key — public tables)
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/businesses?slug=eq.${slug}&select=id,name,timezone`,
      { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` } }
    );
    const data = await res.json();
    if (!data[0]) { setError("Business not found."); setLoading(false); return; }

    const biz = data[0] as Business;
    setBusiness(biz);

    // Fetch services and rules in parallel
    const [svcRes, rulesRes] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/service_durations?business_id=eq.${biz.id}&select=service_name,duration_minutes`, {
        headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` },
      }),
      fetch(`${SUPABASE_URL}/rest/v1/availability_rules?business_id=eq.${biz.id}&select=*`, {
        headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` },
      }),
    ]);

    setServices(await svcRes.json());
    setRules(await rulesRes.json());
    setLoading(false);
  }

  // Generate time slots for selected date + service
  useEffect(() => {
    if (!selectedDate || !selectedService || rules.length === 0) return;

    const svc        = services.find((s) => s.service_name === selectedService);
    const duration   = svc?.duration_minutes ?? 60;
    const date       = new Date(selectedDate + "T00:00:00");
    const dayOfWeek  = date.getDay();
    const rule       = rules.find((r) => r.day_of_week === dayOfWeek);

    if (!rule || rule.is_closed) { setSlots([]); return; }

    const [openH, openM]   = rule.open_time.split(":").map(Number);
    const [closeH, closeM] = rule.close_time.split(":").map(Number);

    const generatedSlots: TimeSlot[] = [];
    const cursor = new Date(date);
    cursor.setHours(openH, openM, 0, 0);
    const closeTime = new Date(date);
    closeTime.setHours(closeH, closeM, 0, 0);

    while (cursor < closeTime) {
      const end = new Date(cursor.getTime() + duration * 60000);
      if (end > closeTime) break;

      generatedSlots.push({
        label:    cursor.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", hour12: true }),
        datetime: cursor.toISOString(),
      });

      cursor.setTime(cursor.getTime() + duration * 60000);
    }

    setSlots(generatedSlots);
    setSelectedSlot("");
  }, [selectedDate, selectedService, rules, services]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.casl_consent) return;
    if (!selectedSlot || !selectedService || !business) return;

    setSubmitting(true);

    const svc    = services.find((s) => s.service_name === selectedService);
    const dur    = svc?.duration_minutes ?? 60;
    const start  = new Date(selectedSlot);
    const end    = new Date(start.getTime() + dur * 60000);

    const res = await fetch(`${SUPABASE_URL}/functions/v1/submit-booking`, {
      method:  "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON },
      body:    JSON.stringify({
        business_slug:      slug,
        first_name:         form.first_name,
        last_name:          form.last_name,
        phone:              form.phone || undefined,
        email:              form.email || undefined,
        service_name:       selectedService,
        requested_datetime: start.toISOString(),
        casl_consent:       form.casl_consent,
      }),
    });

    const data = await res.json();
    setSubmitting(false);

    if (!res.ok) {
      setError(data.error ?? "Booking failed. Please try again.");
      return;
    }

    setReference(data.reference);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-muted-foreground">Loading…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center max-w-md p-6">
          <p className="text-destructive font-medium">{error}</p>
        </div>
      </div>
    );
  }

  if (reference) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-sm p-8 text-center space-y-4">
          <CheckCircle className="h-12 w-12 text-green-500 mx-auto" />
          <h1 className="text-2xl font-bold">Booking Request Received!</h1>
          <p className="text-muted-foreground">
            Thanks {form.first_name}! We'll confirm your <strong>{selectedService}</strong> appointment shortly.
          </p>
          <div className="p-4 rounded-lg bg-muted/30">
            <div className="text-xs text-muted-foreground">Reference Number</div>
            <div className="text-lg font-mono font-bold">#{reference}</div>
          </div>
          <p className="text-xs text-muted-foreground">
            You'll receive a confirmation message at {form.email || form.phone}.
          </p>
        </div>
      </div>
    );
  }

  // Min booking date: today
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-12">
      <div className="max-w-lg mx-auto space-y-6">
        {/* Business header */}
        <div className="text-center">
          <h1 className="text-2xl font-bold">{business?.name}</h1>
          <p className="text-muted-foreground mt-1">Book an appointment</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-6 shadow-sm space-y-5">
          {/* Service selector */}
          <div className="space-y-2">
            <Label>Service *</Label>
            <Select value={selectedService} onValueChange={setSelectedService}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a service…" />
              </SelectTrigger>
              <SelectContent>
                {services.map((s) => (
                  <SelectItem key={s.service_name} value={s.service_name}>
                    {s.service_name} — {s.duration_minutes} min
                  </SelectItem>
                ))}
                {services.length === 0 && (
                  <SelectItem value="_none" disabled>No services available</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>

          {/* Date picker */}
          {selectedService && (
            <div className="space-y-2">
              <Label>Date *</Label>
              <Input
                type="date"
                min={today}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                required
              />
            </div>
          )}

          {/* Time slots */}
          {slots.length > 0 && (
            <div className="space-y-2">
              <Label>Time *</Label>
              <div className="grid grid-cols-3 gap-2">
                {slots.map((slot) => (
                  <button
                    key={slot.datetime}
                    type="button"
                    onClick={() => setSelectedSlot(slot.datetime)}
                    className={`py-2 px-3 rounded-lg border text-sm font-medium transition-colors ${
                      selectedSlot === slot.datetime
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <Clock className="h-3 w-3 inline mr-1" />
                    {slot.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {selectedDate && selectedService && slots.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-2">
              No available slots on this day.
            </p>
          )}

          {/* Contact details */}
          {selectedSlot && (
            <>
              <div className="pt-2 border-t space-y-4">
                <h3 className="font-medium text-sm">Your Details</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>First Name *</Label>
                    <Input
                      placeholder="Jane"
                      value={form.first_name}
                      onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Last Name</Label>
                    <Input
                      placeholder="Smith"
                      value={form.last_name}
                      onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Phone</Label>
                  <Input
                    type="tel"
                    placeholder="+1 555 000 0000"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    placeholder="jane@example.com"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </div>

                {/* CASL consent */}
                <div className="flex items-start gap-3 p-3 rounded-lg border bg-muted/20">
                  <Checkbox
                    id="casl"
                    checked={form.casl_consent}
                    onCheckedChange={(v) => setForm((f) => ({ ...f, casl_consent: !!v }))}
                    required
                  />
                  <Label htmlFor="casl" className="text-sm cursor-pointer leading-relaxed">
                    I agree to receive appointment reminders and updates via SMS and/or email from{" "}
                    <strong>{business?.name}</strong>. I can unsubscribe at any time. *
                  </Label>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={submitting || !form.casl_consent || !form.first_name}
              >
                {submitting ? "Submitting…" : "Request Booking"}
              </Button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
