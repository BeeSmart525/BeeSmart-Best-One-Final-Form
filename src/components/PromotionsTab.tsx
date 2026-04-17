// lovable-components/PromotionsTab.tsx
// Campaign builder + audience preview + sent/draft campaigns list

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { Plus, Send, Edit, Trash2, Users } from "lucide-react";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

interface Promotion {
  id: string;
  name: string;
  message: string;
  channel: string;
  criteria: Record<string, unknown>;
  scheduled_at: string | null;
  sent_at: string | null;
  status: "draft" | "scheduled" | "sent";
  created_at: string;
}

interface Criteria {
  last_visit_before_days?: number;
  total_visits_less_than?: number;
  has_tag?: string;
}

interface Props {
  businessId: string;
}

const EMPTY_FORM = {
  name: "",
  message: "",
  channel: "both",
  criteria: {} as Criteria,
  scheduled_at: "",
  send_now: true,
};

export default function PromotionsTab({ businessId }: Props) {
  const [promotions, setPromotions]       = useState<Promotion[]>([]);
  const [showBuilder, setShowBuilder]     = useState(false);
  const [form, setForm]                   = useState(EMPTY_FORM);
  const [audienceCount, setAudienceCount] = useState<number | null>(null);
  const [sending, setSending]             = useState<string | null>(null);
  const [saving, setSaving]               = useState(false);
  const [editId, setEditId]               = useState<string | null>(null);

  useEffect(() => { fetchPromotions(); }, [businessId]);

  async function fetchPromotions() {
    const { data } = await supabase
      .from("promotions")
      .select("*")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false });
    setPromotions(data ?? []);
  }

  // Debounced audience preview
  const previewAudience = useCallback(
    debounce(async (criteria: Criteria) => {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/preview-audience`,
        {
          method:  "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
          body:    JSON.stringify({ business_id: businessId, criteria }),
        }
      );
      const data = await res.json();
      setAudienceCount(data.count ?? 0);
    }, 500),
    [businessId]
  );

  useEffect(() => {
    previewAudience(form.criteria);
  }, [form.criteria]);

  async function handleSave(asDraft = false) {
    if (!form.name || !form.message) {
      toast({ title: "Missing fields", description: "Name and message required", variant: "destructive" });
      return;
    }

    setSaving(true);

    const payload = {
      business_id:  businessId,
      name:         form.name,
      message:      form.message,
      channel:      form.channel,
      criteria:     form.criteria,
      scheduled_at: !form.send_now && form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
      status:       asDraft ? "draft" : (form.send_now ? "draft" : "scheduled"),
    };

    let error: { message: string } | null = null;
    let promoId = editId;

    if (editId) {
      const res = await supabase.from("promotions").update(payload).eq("id", editId);
      error = res.error;
    } else {
      const res = await supabase.from("promotions").insert(payload).select("id").single();
      error = res.error;
      promoId = res.data?.id ?? null;
    }

    setSaving(false);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }

    if (!asDraft && form.send_now && promoId) {
      await sendPromotion(promoId);
    }

    toast({ title: asDraft ? "Saved as draft" : "Promotion launched!" });
    setShowBuilder(false);
    setForm(EMPTY_FORM);
    setEditId(null);
    fetchPromotions();
  }

  async function sendPromotion(promoId: string) {
    setSending(promoId);
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-promotion`, {
      method:  "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
      body:    JSON.stringify({ promotion_id: promoId }),
    });
    const result = await res.json();
    setSending(null);

    if (res.ok) {
      toast({ title: "Promotion sent!", description: `${result.sent} sent, ${result.skipped} skipped` });
    } else {
      toast({ title: "Send failed", description: result.error, variant: "destructive" });
    }
    fetchPromotions();
  }

  async function deletePromotion(promoId: string) {
    await supabase.from("promotions").delete().eq("id", promoId);
    fetchPromotions();
  }

  function editPromotion(p: Promotion) {
    setEditId(p.id);
    setForm({
      name:         p.name,
      message:      p.message,
      channel:      p.channel,
      criteria:     p.criteria as Criteria,
      scheduled_at: p.scheduled_at ?? "",
      send_now:     !p.scheduled_at,
    });
    setShowBuilder(true);
  }

  const drafts = promotions.filter((p) => p.status === "draft");
  const sent   = promotions.filter((p) => p.status === "sent");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Promotions</h2>
          <p className="text-sm text-muted-foreground">Send targeted campaigns to your client base</p>
        </div>
        <Button onClick={() => { setShowBuilder(true); setEditId(null); setForm(EMPTY_FORM); }}>
          <Plus className="h-4 w-4 mr-2" />
          New Campaign
        </Button>
      </div>

      {/* Campaign Builder Dialog */}
      <Dialog open={showBuilder} onOpenChange={setShowBuilder}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editId ? "Edit Campaign" : "New Campaign"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Campaign Name *</Label>
              <Input
                placeholder="e.g. Spring Special — Lapsed Clients"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label>Message *</Label>
              <Textarea
                placeholder="Hi! We miss you at {{business_name}}…"
                value={form.message}
                onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                rows={4}
              />
            </div>

            <div className="space-y-2">
              <Label>Channel</Label>
              <Select value={form.channel} onValueChange={(v) => setForm((f) => ({ ...f, channel: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sms">SMS only</SelectItem>
                  <SelectItem value="email">Email only</SelectItem>
                  <SelectItem value="both">SMS + Email</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Audience Criteria */}
            <div className="space-y-3 p-4 rounded-lg border bg-muted/30">
              <Label className="text-sm font-semibold">Audience Criteria</Label>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Last visit before X days ago</Label>
                  <Input
                    type="number"
                    placeholder="e.g. 30"
                    value={form.criteria.last_visit_before_days ?? ""}
                    onChange={(e) => setForm((f) => ({
                      ...f,
                      criteria: { ...f.criteria, last_visit_before_days: e.target.value ? Number(e.target.value) : undefined },
                    }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Total visits less than</Label>
                  <Input
                    type="number"
                    placeholder="e.g. 5"
                    value={form.criteria.total_visits_less_than ?? ""}
                    onChange={(e) => setForm((f) => ({
                      ...f,
                      criteria: { ...f.criteria, total_visits_less_than: e.target.value ? Number(e.target.value) : undefined },
                    }))}
                  />
                </div>
                <div className="space-y-1 col-span-2">
                  <Label className="text-xs">Has tag</Label>
                  <Input
                    placeholder="e.g. vip, lapsed, new"
                    value={form.criteria.has_tag ?? ""}
                    onChange={(e) => setForm((f) => ({
                      ...f,
                      criteria: { ...f.criteria, has_tag: e.target.value || undefined },
                    }))}
                  />
                </div>
              </div>

              {/* Live audience preview */}
              <div className="flex items-center gap-2 mt-2 text-sm">
                <Users className="h-4 w-4 text-muted-foreground" />
                {audienceCount === null ? (
                  <span className="text-muted-foreground">Estimating audience…</span>
                ) : (
                  <span>
                    Estimated recipients:{" "}
                    <strong>{audienceCount.toLocaleString()}</strong>{" "}
                    {form.channel === "both" ? "contacts (×2 channels)" : "contacts"}
                  </span>
                )}
              </div>
            </div>

            {/* Schedule */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Switch
                  checked={form.send_now}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, send_now: v }))}
                />
                <Label>Send immediately</Label>
              </div>
              {!form.send_now && (
                <div className="space-y-1">
                  <Label className="text-xs">Schedule for</Label>
                  <Input
                    type="datetime-local"
                    value={form.scheduled_at}
                    onChange={(e) => setForm((f) => ({ ...f, scheduled_at: e.target.value }))}
                  />
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <Button onClick={() => handleSave(false)} disabled={saving} className="flex-1">
                <Send className="h-4 w-4 mr-2" />
                {form.send_now ? "Send Now" : "Schedule"}
              </Button>
              <Button variant="outline" onClick={() => handleSave(true)} disabled={saving}>
                Save Draft
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Draft campaigns */}
      {drafts.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Drafts</h3>
          {drafts.map((p) => (
            <div key={p.id} className="flex items-center gap-3 p-3 rounded-lg border">
              <div className="flex-1">
                <div className="font-medium text-sm">{p.name}</div>
                <div className="text-xs text-muted-foreground">{p.message.slice(0, 80)}…</div>
              </div>
              <Badge variant="secondary">Draft</Badge>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" onClick={() => editPromotion(p)}>
                  <Edit className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => sendPromotion(p.id)}
                  disabled={sending === p.id}
                >
                  <Send className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deletePromotion(p.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Sent campaigns */}
      {sent.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Sent</h3>
          <div className="rounded-lg border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-4 py-2 text-left">Name</th>
                  <th className="px-4 py-2 text-center">Sent At</th>
                  <th className="px-4 py-2 text-center">Channel</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {sent.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2 font-medium">{p.name}</td>
                    <td className="px-4 py-2 text-center text-muted-foreground">
                      {p.sent_at ? new Date(p.sent_at).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-2 text-center">
                      <Badge variant="outline">{p.channel}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function debounce<T extends (...args: unknown[]) => unknown>(fn: T, ms: number): T {
  let timer: ReturnType<typeof setTimeout>;
  return ((...args: unknown[]) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  }) as T;
}
