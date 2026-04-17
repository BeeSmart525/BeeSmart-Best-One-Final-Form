// lovable-components/OnboardingWizard.tsx
// 6-step onboarding wizard for new businesses. Progress saved to localStorage.

import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/hooks/use-toast";
import { CheckCircle, Upload, Plus, Trash2, ArrowRight } from "lucide-react";
import ConnectCalendarButton from "./ConnectCalendarButton";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

const STORAGE_KEY = "beesmart_onboarding_state";
const TIMEZONES = [
  "America/Toronto", "America/New_York", "America/Chicago",
  "America/Denver", "America/Los_Angeles", "America/Vancouver",
  "America/Edmonton", "America/Winnipeg", "America/Halifax",
];

interface ServiceEntry { name: string; duration: number }
interface ContactRow   { first_name: string; last_name: string; phone: string; email: string; tags: string }

interface OnboardingState {
  step:         number;
  businessName: string;
  slug:         string;
  timezone:     string;
  businessId:   string | null;
  services:     ServiceEntry[];
  contacts:     ContactRow[];
  testContactId: string | null;
}

const DEFAULT_STATE: OnboardingState = {
  step:         1,
  businessName: "",
  slug:         "",
  timezone:     "America/Toronto",
  businessId:   null,
  services:     [{ name: "", duration: 60 }],
  contacts:     [],
  testContactId: null,
};

interface Props {
  onComplete?: (businessId: string) => void;
}

export default function OnboardingWizard({ onComplete }: Props) {
  const [state, setState] = useState<OnboardingState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_STATE;
    } catch { return DEFAULT_STATE; }
  });
  const [saving, setSaving]   = useState(false);
  const fileInputRef          = useRef<HTMLInputElement>(null);
  const [csvPreview, setCsvPreview] = useState<ContactRow[]>([]);
  const [testStatus, setTestStatus] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  // Persist to localStorage on every change
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  function set(partial: Partial<OnboardingState>) {
    setState((s) => ({ ...s, ...partial }));
  }

  function autoSlug(name: string) {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  // ── Step 1: Business info ────────────────────────────────────────────────
  async function saveStep1() {
    if (!state.businessName || !state.slug) return;
    setSaving(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const { data, error } = await supabase
      .from("businesses")
      .upsert(
        { name: state.businessName, slug: state.slug, timezone: state.timezone, owner_id: user.id },
        { onConflict: "slug" }
      )
      .select("id")
      .single();

    setSaving(false);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    set({ businessId: data.id, step: 2 });
  }

  // ── Step 2: Services ─────────────────────────────────────────────────────
  async function saveStep2() {
    if (!state.businessId) return;
    setSaving(true);

    const valid = state.services.filter((s) => s.name);
    for (const svc of valid) {
      await supabase.from("service_durations").upsert(
        { business_id: state.businessId, service_name: svc.name, duration_minutes: svc.duration },
        { onConflict: "business_id,service_name" }
      );
    }

    setSaving(false);
    set({ step: 3 });
  }

  // ── Step 4: CSV import ───────────────────────────────────────────────────
  function parseCsv(text: string): ContactRow[] {
    const lines = text.trim().split("\n");
    if (lines.length < 2) return [];
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/"/g, ""));
    return lines.slice(1).map((line) => {
      const vals = line.split(",").map((v) => v.trim().replace(/"/g, ""));
      const row: Record<string, string> = {};
      headers.forEach((h, i) => { row[h] = vals[i] ?? ""; });
      return {
        first_name: row["first_name"] ?? row["firstname"] ?? row["first"] ?? "",
        last_name:  row["last_name"]  ?? row["lastname"]  ?? row["last"]  ?? "",
        phone:      row["phone"]      ?? row["mobile"]    ?? "",
        email:      row["email"]      ?? "",
        tags:       row["tags"]       ?? "",
      };
    }).filter((r) => r.first_name || r.email || r.phone);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const rows = parseCsv(ev.target?.result as string);
      setCsvPreview(rows.slice(0, 5));
      set({ contacts: rows });
    };
    reader.readAsText(file);
  }

  async function importContacts() {
    if (!state.businessId || state.contacts.length === 0) { set({ step: 5 }); return; }
    setSaving(true);

    const batch = state.contacts.map((c) => ({
      business_id:  state.businessId,
      first_name:   c.first_name,
      last_name:    c.last_name,
      phone:        c.phone || null,
      email:        c.email || null,
      tags:         c.tags ? c.tags.split(";").map((t) => t.trim()) : [],
      casl_consent: false, // set via consent_provenance below
    }));

    const { data: insertedContacts, error } = await supabase
      .from("contacts")
      .upsert(batch, { onConflict: "business_id,email", ignoreDuplicates: false })
      .select("id");

    if (!error && insertedContacts) {
      // Record consent provenance for each
      const provenance = insertedContacts.map((c: { id: string }) => ({
        contact_id:      c.id,
        consent_given:   false,
        method:          "import",
        consent_channel: "both",
        notes:           "Imported via onboarding CSV upload",
      }));
      await supabase.from("consent_provenance").insert(provenance);

      const firstId = insertedContacts[0]?.id ?? null;
      set({ testContactId: firstId, step: 5 });
    }

    setSaving(false);
    if (error) toast({ title: "Import warning", description: error.message, variant: "destructive" });
    else toast({ title: `${insertedContacts?.length ?? 0} contacts imported` });
  }

  // ── Step 5: Test notification ────────────────────────────────────────────
  async function sendTest() {
    if (!state.testContactId || !state.businessId) return;
    setTestStatus("sending");

    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-notifications`, {
      method:  "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
      body:    JSON.stringify({
        notification_type: "appointment_confirmation",
        business_id:       state.businessId,
        contact_id:        state.testContactId,
        force:             true,
      }),
    });

    setTestStatus(res.ok ? "sent" : "failed");
  }

  // ── Step 6: Done ────────────────────────────────────────────────────────
  function finish() {
    localStorage.removeItem(STORAGE_KEY);
    if (state.businessId) onComplete?.(state.businessId);
  }

  const progress = ((state.step - 1) / 5) * 100;

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-12">
      <div className="max-w-lg w-full space-y-6">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-2xl font-bold">Welcome to Bee Smart 🐝</h1>
          <p className="text-muted-foreground mt-1">Let's get you set up in under 5 minutes.</p>
        </div>

        {/* Progress */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Step {state.step} of 6</span>
            <span>{Math.round(progress)}% complete</span>
          </div>
          <Progress value={progress} />
        </div>

        {/* Step content */}
        <div className="bg-white rounded-2xl border p-6 shadow-sm space-y-5">

          {/* ── Step 1 ── */}
          {state.step === 1 && (
            <>
              <h2 className="font-semibold">Your Business</h2>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Business Name *</Label>
                  <Input
                    placeholder="Bella Beauty Studio"
                    value={state.businessName}
                    onChange={(e) => set({ businessName: e.target.value, slug: autoSlug(e.target.value) })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Booking URL Slug *</Label>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground shrink-0">/book/</span>
                    <Input
                      value={state.slug}
                      onChange={(e) => set({ slug: autoSlug(e.target.value) })}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Timezone</Label>
                  <select
                    className="w-full border rounded-md px-3 py-2 text-sm"
                    value={state.timezone}
                    onChange={(e) => set({ timezone: e.target.value })}
                  >
                    {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                  </select>
                </div>
              </div>
              <Button
                className="w-full"
                onClick={saveStep1}
                disabled={saving || !state.businessName || !state.slug}
              >
                {saving ? "Saving…" : "Continue"} <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </>
          )}

          {/* ── Step 2 ── */}
          {state.step === 2 && (
            <>
              <h2 className="font-semibold">Your Services</h2>
              <p className="text-sm text-muted-foreground">Add the services you offer and how long they take.</p>
              <div className="space-y-2">
                {state.services.map((svc, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <Input
                      placeholder="Service name"
                      value={svc.name}
                      onChange={(e) => {
                        const svcs = [...state.services];
                        svcs[i].name = e.target.value;
                        set({ services: svcs });
                      }}
                      className="flex-1"
                    />
                    <Input
                      type="number"
                      min={5}
                      value={svc.duration}
                      onChange={(e) => {
                        const svcs = [...state.services];
                        svcs[i].duration = Number(e.target.value);
                        set({ services: svcs });
                      }}
                      className="w-20"
                    />
                    <span className="text-xs text-muted-foreground shrink-0">min</span>
                    {state.services.length > 1 && (
                      <button
                        onClick={() => set({ services: state.services.filter((_, j) => j !== i) })}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => set({ services: [...state.services, { name: "", duration: 60 }] })}
                >
                  <Plus className="h-3 w-3 mr-1" /> Add Service
                </Button>
              </div>
              <Button className="w-full" onClick={saveStep2} disabled={saving}>
                {saving ? "Saving…" : "Continue"} <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </>
          )}

          {/* ── Step 3 ── */}
          {state.step === 3 && (
            <>
              <h2 className="font-semibold">Connect Google Calendar</h2>
              <p className="text-sm text-muted-foreground">
                Enable smart rebooking and automatic slot detection.
              </p>
              {state.businessId && <ConnectCalendarButton businessId={state.businessId} />}
              <div className="flex gap-2">
                <Button className="flex-1" onClick={() => set({ step: 4 })}>
                  Continue <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
                <Button variant="outline" onClick={() => set({ step: 4 })}>
                  Skip for now
                </Button>
              </div>
            </>
          )}

          {/* ── Step 4 ── */}
          {state.step === 4 && (
            <>
              <h2 className="font-semibold">Import Contacts</h2>
              <p className="text-sm text-muted-foreground">
                Upload a CSV with columns: first_name, last_name, phone, email, tags
              </p>
              <div
                className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer hover:border-primary transition-colors"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                <p className="text-sm text-muted-foreground">
                  Click to upload CSV or drag & drop
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>

              {csvPreview.length > 0 && (
                <div className="rounded-lg border overflow-hidden">
                  <div className="px-3 py-2 bg-muted/50 text-xs font-medium">
                    Preview — first 5 rows ({state.contacts.length} total)
                  </div>
                  <table className="w-full text-xs">
                    <thead className="bg-muted/20">
                      <tr>
                        <th className="px-3 py-1 text-left">Name</th>
                        <th className="px-3 py-1 text-left">Phone</th>
                        <th className="px-3 py-1 text-left">Email</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {csvPreview.map((r, i) => (
                        <tr key={i}>
                          <td className="px-3 py-1">{r.first_name} {r.last_name}</td>
                          <td className="px-3 py-1 text-muted-foreground">{r.phone}</td>
                          <td className="px-3 py-1 text-muted-foreground">{r.email}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex gap-2">
                <Button className="flex-1" onClick={importContacts} disabled={saving}>
                  {saving ? "Importing…" : state.contacts.length > 0 ? `Import ${state.contacts.length} Contacts` : "Skip"}
                  <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
                {state.contacts.length === 0 && (
                  <Button variant="outline" onClick={() => set({ step: 5 })}>Skip</Button>
                )}
              </div>
            </>
          )}

          {/* ── Step 5 ── */}
          {state.step === 5 && (
            <>
              <h2 className="font-semibold">Send a Test Notification</h2>
              <p className="text-sm text-muted-foreground">
                Verify your SMS and email are working before going live.
              </p>

              {state.testContactId ? (
                <div className="space-y-3">
                  <p className="text-sm">
                    We'll send a test confirmation to the first contact in your imported list.
                  </p>
                  <Button
                    className="w-full"
                    onClick={sendTest}
                    disabled={testStatus === "sending" || testStatus === "sent"}
                  >
                    {testStatus === "idle"    && "Send Test Notification"}
                    {testStatus === "sending" && "Sending…"}
                    {testStatus === "sent"    && "✓ Sent!"}
                    {testStatus === "failed"  && "Retry Test"}
                  </Button>
                  {testStatus === "sent" && (
                    <p className="text-xs text-green-600 text-center">
                      Notification sent successfully!
                    </p>
                  )}
                  {testStatus === "failed" && (
                    <p className="text-xs text-destructive text-center">
                      Send failed. Check your Twilio/Resend secrets.
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No contacts imported — skipping test.
                </p>
              )}

              <Button
                className="w-full"
                variant={testStatus === "sent" ? "default" : "outline"}
                onClick={() => set({ step: 6 })}
              >
                {testStatus === "sent" ? "Continue to Dashboard" : "Skip test"}{" "}
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </>
          )}

          {/* ── Step 6 ── */}
          {state.step === 6 && (
            <>
              <div className="text-center space-y-3">
                <CheckCircle className="h-12 w-12 text-green-500 mx-auto" />
                <h2 className="font-bold text-xl">You're all set! 🎉</h2>
                <p className="text-muted-foreground text-sm">
                  Bee Smart is configured and your automations are running.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Button variant="outline" size="sm" asChild>
                  <a href="/dashboard">Dashboard</a>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <a href="/appointments">Appointments</a>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <a href="/settings">Settings</a>
                </Button>
              </div>
              <Button className="w-full" onClick={finish}>
                Go to Dashboard
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
