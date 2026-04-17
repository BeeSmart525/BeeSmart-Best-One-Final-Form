// lovable-components/BillingSettings.tsx
// Current plan, usage bar, upgrade CTA, plan comparison, Stripe portal link

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CheckCircle, AlertTriangle, ExternalLink, Zap } from "lucide-react";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

const PLANS = [
  {
    key:      "starter",
    name:     "Starter",
    price:    "$29/mo",
    messages: 500,
    features: ["500 messages/month", "All 6 automations", "Google Calendar sync", "Public booking page"],
  },
  {
    key:      "growth",
    name:     "Growth",
    price:    "$79/mo",
    messages: 2000,
    features: ["2,000 messages/month", "Everything in Starter", "Waitlist management", "Promotions & campaigns", "Team members (5)"],
    popular:  true,
  },
  {
    key:      "pro",
    name:     "Pro",
    price:    "$149/mo",
    messages: 999999,
    features: ["Unlimited messages", "Everything in Growth", "Multi-location", "Advanced analytics", "Priority support"],
  },
];

interface Subscription {
  plan: string;
  status: string;
  current_period_end: string | null;
}

interface Usage {
  messages_sent: number;
  messages_limit: number;
}

interface Props {
  businessId: string;
}

export default function BillingSettings({ businessId }: Props) {
  const [sub, setSub]     = useState<Subscription | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchBillingData(); }, [businessId]);

  async function fetchBillingData() {
    setLoading(true);

    const month = new Date();
    month.setDate(1);
    month.setHours(0, 0, 0, 0);

    const [subRes, usageRes] = await Promise.all([
      supabase.from("subscriptions").select("plan, status, current_period_end").eq("business_id", businessId).maybeSingle(),
      supabase.from("monthly_usage").select("messages_sent, messages_limit").eq("business_id", businessId).eq("month", month.toISOString().slice(0, 10)).maybeSingle(),
    ]);

    setSub(subRes.data ?? null);
    setUsage(usageRes.data ?? null);
    setLoading(false);
  }

  if (loading) return <div className="p-6 text-muted-foreground">Loading billing data…</div>;

  const plan      = sub?.plan ?? "starter";
  const planDef   = PLANS.find((p) => p.key === plan) ?? PLANS[0];
  const sent      = usage?.messages_sent ?? 0;
  const limit     = usage?.messages_limit ?? planDef.messages;
  const pct       = Math.min((sent / limit) * 100, 100);
  const atWarning = pct >= 80;
  const atLimit   = sent >= limit;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Billing & Plan</h2>
        <p className="text-sm text-muted-foreground">Manage your subscription and usage.</p>
      </div>

      {/* Current plan card */}
      <div className="rounded-xl border p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-base">{planDef.name} Plan</h3>
              <Badge
                variant={sub?.status === "active" ? "default" : "destructive"}
                className="text-xs capitalize"
              >
                {sub?.status ?? "no subscription"}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {planDef.price} · renews{" "}
              {sub?.current_period_end
                ? new Date(sub.current_period_end).toLocaleDateString()
                : "—"}
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <a href={`${import.meta.env.VITE_STRIPE_PORTAL_URL}?prefilled_email=`} target="_blank" rel="noreferrer">
              <ExternalLink className="h-3 w-3 mr-1" />
              Manage Billing
            </a>
          </Button>
        </div>

        {/* Usage bar */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Messages this month</span>
            <span className={atWarning ? "text-amber-600 font-medium" : "font-medium"}>
              {sent.toLocaleString()} / {limit === 999999 ? "∞" : limit.toLocaleString()}
            </span>
          </div>
          <Progress value={limit === 999999 ? 5 : pct} className={atWarning ? "[&>div]:bg-amber-500" : ""} />
        </div>

        {/* Warnings */}
        {atLimit && (
          <Alert className="border-destructive/30 bg-destructive/5">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            <AlertDescription className="text-destructive text-sm">
              You've reached your monthly message limit. Notifications are paused.{" "}
              <strong>Upgrade now</strong> to resume sending.
            </AlertDescription>
          </Alert>
        )}
        {atWarning && !atLimit && (
          <Alert className="border-amber-200 bg-amber-50">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-amber-800 text-sm">
              You've used <strong>{Math.round(pct)}%</strong> of your monthly messages.
              Consider upgrading to avoid interruptions.
            </AlertDescription>
          </Alert>
        )}
      </div>

      {/* Plan comparison table */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold">Plans</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {PLANS.map((p) => (
            <div
              key={p.key}
              className={`rounded-xl border p-4 space-y-3 relative ${
                p.popular ? "border-primary shadow-sm" : ""
              } ${plan === p.key ? "bg-primary/5" : ""}`}
            >
              {p.popular && (
                <div className="absolute -top-2 left-4">
                  <span className="bg-primary text-primary-foreground text-xs px-2 py-0.5 rounded-full">
                    Most Popular
                  </span>
                </div>
              )}
              <div>
                <div className="font-semibold">{p.name}</div>
                <div className="text-xl font-bold mt-1">{p.price}</div>
              </div>
              <ul className="space-y-1.5">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs">
                    <CheckCircle className="h-3.5 w-3.5 text-green-500 shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
              {plan === p.key ? (
                <Badge variant="secondary" className="w-full justify-center">Current Plan</Badge>
              ) : (
                <Button
                  size="sm"
                  className="w-full"
                  variant={p.popular ? "default" : "outline"}
                  asChild
                >
                  <a href={`${import.meta.env.VITE_STRIPE_CHECKOUT_URL}?plan=${p.key}&business_id=${businessId}`}>
                    <Zap className="h-3 w-3 mr-1" />
                    {PLANS.indexOf(p) > PLANS.findIndex((x) => x.key === plan) ? "Upgrade" : "Downgrade"}
                  </a>
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
