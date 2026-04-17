// lovable-components/AvailabilitySettings.tsx
// Weekly availability grid + service duration manager

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { Plus, Trash2, Save } from "lucide-react";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

interface Rule {
  id?: string;
  business_id: string;
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_closed: boolean;
}

interface ServiceDuration {
  id?: string;
  business_id: string;
  service_name: string;
  duration_minutes: number;
  buffer_minutes: number;
}

interface Props {
  businessId: string;
}

export default function AvailabilitySettings({ businessId }: Props) {
  const [rules, setRules]       = useState<Rule[]>([]);
  const [services, setServices] = useState<ServiceDuration[]>([]);
  const [saving, setSaving]     = useState(false);

  useEffect(() => {
    fetchRules();
    fetchServices();
  }, [businessId]);

  async function fetchRules() {
    const { data } = await supabase
      .from("availability_rules")
      .select("*")
      .eq("business_id", businessId)
      .order("day_of_week");

    // Fill in missing days with defaults
    const existingDays = new Set((data ?? []).map((r: Rule) => r.day_of_week));
    const defaults: Rule[] = DAYS.map((_, i) => ({
      business_id: businessId,
      day_of_week: i,
      open_time:   "09:00",
      close_time:  "17:00",
      is_closed:   i === 0 || i === 6, // closed Sun/Sat by default
    })).filter((d) => !existingDays.has(d.day_of_week));

    const allRules = [...(data ?? []), ...defaults].sort((a, b) => a.day_of_week - b.day_of_week);
    setRules(allRules);
  }

  async function fetchServices() {
    const { data } = await supabase
      .from("service_durations")
      .select("*")
      .eq("business_id", businessId)
      .order("service_name");
    setServices(data ?? []);
  }

  function updateRule(dayOfWeek: number, field: keyof Rule, value: string | boolean) {
    setRules((prev) =>
      prev.map((r) =>
        r.day_of_week === dayOfWeek ? { ...r, [field]: value } : r
      )
    );
  }

  function addService() {
    setServices((prev) => [
      ...prev,
      { business_id: businessId, service_name: "", duration_minutes: 60, buffer_minutes: 0 },
    ]);
  }

  function updateService(index: number, field: keyof ServiceDuration, value: string | number) {
    setServices((prev) => prev.map((s, i) => i === index ? { ...s, [field]: value } : s));
  }

  async function removeService(index: number) {
    const svc = services[index];
    if (svc.id) {
      await supabase.from("service_durations").delete().eq("id", svc.id);
    }
    setServices((prev) => prev.filter((_, i) => i !== index));
  }

  async function save() {
    setSaving(true);

    // Upsert availability rules
    const ruleErrors: string[] = [];
    for (const rule of rules) {
      const { error } = await supabase
        .from("availability_rules")
        .upsert({ ...rule, business_id: businessId }, { onConflict: "business_id,day_of_week" });
      if (error) ruleErrors.push(error.message);
    }

    // Upsert service durations (skip empty service names)
    for (const svc of services.filter((s) => s.service_name)) {
      await supabase
        .from("service_durations")
        .upsert({ ...svc, business_id: businessId }, { onConflict: "business_id,service_name" });
    }

    setSaving(false);

    if (ruleErrors.length > 0) {
      toast({ title: "Some errors occurred", description: ruleErrors.join(", "), variant: "destructive" });
    } else {
      toast({ title: "Availability saved!" });
    }

    fetchRules();
    fetchServices();
  }

  return (
    <div className="space-y-8">
      {/* Weekly availability */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Weekly Hours</h2>
        <div className="rounded-lg border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="px-4 py-2 text-left w-32">Day</th>
                <th className="px-4 py-2 text-center w-24">Open</th>
                <th className="px-4 py-2 text-center">Open Time</th>
                <th className="px-4 py-2 text-center">Close Time</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rules.map((rule) => (
                <tr key={rule.day_of_week} className={rule.is_closed ? "opacity-50" : ""}>
                  <td className="px-4 py-2 font-medium">{DAYS[rule.day_of_week]}</td>
                  <td className="px-4 py-2 text-center">
                    <Switch
                      checked={!rule.is_closed}
                      onCheckedChange={(v) => updateRule(rule.day_of_week, "is_closed", !v)}
                    />
                  </td>
                  <td className="px-4 py-2">
                    <Input
                      type="time"
                      value={rule.open_time}
                      disabled={rule.is_closed}
                      onChange={(e) => updateRule(rule.day_of_week, "open_time", e.target.value)}
                      className="max-w-[120px] mx-auto"
                    />
                  </td>
                  <td className="px-4 py-2">
                    <Input
                      type="time"
                      value={rule.close_time}
                      disabled={rule.is_closed}
                      onChange={(e) => updateRule(rule.day_of_week, "close_time", e.target.value)}
                      className="max-w-[120px] mx-auto"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Service durations */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Services & Durations</h2>
          <Button size="sm" variant="outline" onClick={addService}>
            <Plus className="h-4 w-4 mr-1" />
            Add Service
          </Button>
        </div>

        {services.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No services defined yet. Add your services to enable smart slot availability.
          </p>
        ) : (
          <div className="space-y-2">
            {services.map((svc, i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-lg border">
                <Input
                  placeholder="Service name"
                  value={svc.service_name}
                  onChange={(e) => updateService(i, "service_name", e.target.value)}
                  className="flex-1"
                />
                <div className="space-y-1 text-center">
                  <Label className="text-xs">Duration (min)</Label>
                  <Input
                    type="number"
                    min={5}
                    value={svc.duration_minutes}
                    onChange={(e) => updateService(i, "duration_minutes", Number(e.target.value))}
                    className="w-24"
                  />
                </div>
                <div className="space-y-1 text-center">
                  <Label className="text-xs">Buffer (min)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={svc.buffer_minutes}
                    onChange={(e) => updateService(i, "buffer_minutes", Number(e.target.value))}
                    className="w-24"
                  />
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => removeService(i)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Button onClick={save} disabled={saving} className="gap-2">
        <Save className="h-4 w-4" />
        {saving ? "Saving…" : "Save Availability"}
      </Button>
    </div>
  );
}
