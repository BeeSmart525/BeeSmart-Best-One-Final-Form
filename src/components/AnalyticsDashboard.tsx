// lovable-components/AnalyticsDashboard.tsx
// Analytics dashboard with Recharts + Supabase Realtime

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip,
  CartesianGrid, ResponsiveContainer, Legend,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  MessageSquare, TrendingUp, TrendingDown, RefreshCw, DollarSign, CalendarX,
} from "lucide-react";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

type Period = "7d" | "30d" | "90d";

interface KPI {
  messages_today: number;
  messages_week: number;
  messages_month: number;
  delivery_rate: number;
  rebooking_conversion: number;
  revenue_recovered: number;
}

interface Event {
  id: string;
  notification_type: string;
  channel: string;
  status: string;
  created_at: string;
}

const TYPE_COLORS: Record<string, string> = {
  appointment_confirmation: "#10b981",
  reminder_24h:             "#3b82f6",
  reminder_2h:              "#6366f1",
  no_show_recovery:         "#ef4444",
  review_request:           "#f59e0b",
  rebooking_prompt:         "#8b5cf6",
};

interface Props {
  businessId: string;
}

export default function AnalyticsDashboard({ businessId }: Props) {
  const [period, setPeriod]           = useState<Period>("30d");
  const [kpis, setKpis]               = useState<KPI | null>(null);
  const [perDay, setPerDay]           = useState<{ date: string; sent: number }[]>([]);
  const [noShowTrend, setNoShowTrend] = useState<{ week: string; rate: number }[]>([]);
  const [byType, setByType]           = useState<{ type: string; count: number }[]>([]);
  const [events, setEvents]           = useState<Event[]>([]);
  const [loading, setLoading]         = useState(true);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/get-analytics`, {
      method:  "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
      body:    JSON.stringify({ business_id: businessId, period }),
    });

    if (!res.ok) { setLoading(false); return; }

    const data = await res.json();

    setKpis({
      messages_today:       data.messages.today,
      messages_week:        data.messages.this_week,
      messages_month:       data.messages.this_month,
      delivery_rate:        data.delivery_rate,
      rebooking_conversion: data.rebooking_conversion_rate,
      revenue_recovered:    data.revenue_recovered.estimated_total,
    });

    // Build per-day chart data
    const dayMap = data.messages.per_day as Record<string, number>;
    setPerDay(
      Object.entries(dayMap)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, sent]) => ({ date: date.slice(5), sent }))
    );

    setNoShowTrend(data.no_show_rate_trend);

    setByType(
      Object.entries(data.messages.by_type as Record<string, number>).map(([type, count]) => ({
        type: type.replace(/_/g, " "),
        count,
      }))
    );

    setEvents(data.recent_events ?? []);
    setLoading(false);
  }, [businessId, period]);

  useEffect(() => { fetchAnalytics(); }, [fetchAnalytics]);

  // Realtime subscription on notification_logs
  useEffect(() => {
    const channel = supabase
      .channel("notification_logs_realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notification_logs", filter: `business_id=eq.${businessId}` },
        (payload) => {
          setEvents((prev) => [payload.new as Event, ...prev].slice(0, 20));
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [businessId]);

  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  const fmt = (v: number) => `$${v.toLocaleString()}`;

  return (
    <div className="space-y-6">
      {/* Header + period selector */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Analytics</h2>
        <div className="flex gap-1">
          {(["7d", "30d", "90d"] as Period[]).map((p) => (
            <Button
              key={p}
              size="sm"
              variant={period === p ? "default" : "outline"}
              onClick={() => setPeriod(p)}
            >
              {p}
            </Button>
          ))}
          <Button size="sm" variant="ghost" onClick={fetchAnalytics} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <KPICard
          label="Messages Sent"
          value={kpis?.messages_month ?? "—"}
          icon={<MessageSquare className="h-4 w-4" />}
          sub={`Today: ${kpis?.messages_today ?? 0}`}
        />
        <KPICard
          label="Delivery Rate"
          value={kpis ? pct(kpis.delivery_rate) : "—"}
          icon={<TrendingUp className="h-4 w-4" />}
          positive={kpis ? kpis.delivery_rate > 0.9 : null}
        />
        <KPICard
          label="No-Show Rate"
          value={kpis && noShowTrend.length > 0
            ? pct(noShowTrend[noShowTrend.length - 1].rate)
            : "—"}
          icon={<CalendarX className="h-4 w-4" />}
          positive={false}
        />
        <KPICard
          label="Rebooking Rate"
          value={kpis ? pct(kpis.rebooking_conversion) : "—"}
          icon={<TrendingUp className="h-4 w-4" />}
          positive={kpis ? kpis.rebooking_conversion > 0.3 : null}
        />
        <KPICard
          label="Revenue Recovered"
          value={kpis ? fmt(kpis.revenue_recovered) : "—"}
          icon={<DollarSign className="h-4 w-4" />}
          positive
        />
      </div>

      {/* Messages per day line chart */}
      <div className="rounded-lg border p-4">
        <h3 className="text-sm font-semibold mb-4">Messages Sent Per Day</h3>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={perDay}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Line type="monotone" dataKey="sent" stroke="#10b981" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* No-show rate trend */}
        <div className="rounded-lg border p-4">
          <h3 className="text-sm font-semibold mb-4">No-Show Rate (12 Weeks)</h3>
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={noShowTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="week" tick={{ fontSize: 10 }} />
              <YAxis tickFormatter={(v) => `${(v * 100).toFixed(0)}%`} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => `${(v * 100).toFixed(1)}%`} />
              <Line type="monotone" dataKey="rate" stroke="#ef4444" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Messages by type bar chart */}
        <div className="rounded-lg border p-4">
          <h3 className="text-sm font-semibold mb-4">By Notification Type</h3>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={byType} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="type" tick={{ fontSize: 10 }} width={100} />
              <Tooltip />
              <Bar dataKey="count" fill="#6366f1" radius={[0, 3, 3, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Live events feed */}
      <div className="rounded-lg border">
        <div className="px-4 py-3 border-b flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
          <h3 className="text-sm font-semibold">Live Notification Feed</h3>
          <span className="text-xs text-muted-foreground ml-auto">Last 20 events</span>
        </div>
        <div className="divide-y max-h-64 overflow-y-auto">
          {events.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">
              No events yet. Notifications will appear here in real time.
            </div>
          ) : (
            events.map((e) => (
              <div key={e.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                <div
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: TYPE_COLORS[e.notification_type] ?? "#94a3b8" }}
                />
                <span className="flex-1 capitalize">
                  {e.notification_type.replace(/_/g, " ")}
                </span>
                <Badge
                  variant={e.status === "sent" ? "default" : e.status === "skipped" ? "secondary" : "destructive"}
                  className="text-xs"
                >
                  {e.status}
                </Badge>
                <span className="text-xs text-muted-foreground uppercase">{e.channel}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(e.created_at).toLocaleTimeString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function KPICard({
  label, value, icon, sub, positive,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  sub?: string;
  positive?: boolean | null;
}) {
  return (
    <div className="rounded-lg border p-4 space-y-1">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className={`text-xl font-bold ${
        positive === true  ? "text-green-600" :
        positive === false ? "text-red-500"   : ""
      }`}>
        {value}
      </div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}
