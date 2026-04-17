// lovable-components/RebookingPage.tsx
// Public-facing rebooking page — no login required

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle, Calendar, Clock } from "lucide-react";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

interface Slot {
  start: string;
  end: string;
}

interface RebookingData {
  business_name: string;
  service_name: string;
  duration_minutes: number;
  token: string;
  slots: Slot[];
}

export default function RebookingPage() {
  // Token comes from URL path /rebook/:token
  const token = window.location.pathname.split("/").pop() ?? "";

  const [data, setData]           = useState<RebookingData | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [loading, setLoading]     = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [appointment, setAppointment] = useState<Record<string, string> | null>(null);
  const [error, setError]         = useState<string | null>(null);

  useEffect(() => {
    if (!token) { setError("Invalid rebooking link."); setLoading(false); return; }
    fetchSlots();
  }, [token]);

  async function fetchSlots() {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/handle-rebooking-click?token=${token}`);
    const json = await res.json();
    setLoading(false);

    if (!res.ok) {
      setError(json.error ?? "This link has expired or is invalid.");
      return;
    }

    setData(json);
  }

  async function confirmRebooking() {
    if (!selectedSlot || !data) return;
    setConfirming(true);

    const res = await fetch(`${SUPABASE_URL}/functions/v1/confirm-rebooking`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        token,
        start_time: selectedSlot.start,
        end_time:   selectedSlot.end,
      }),
    });

    const json = await res.json();
    setConfirming(false);

    if (!res.ok) {
      setError(json.error ?? "Booking failed. Please try again.");
      return;
    }

    setAppointment(json.appointment);
    setConfirmed(true);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-muted-foreground">Loading available slots…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center max-w-md p-6">
          <p className="text-destructive font-medium">{error}</p>
          <p className="text-sm text-muted-foreground mt-2">
            This link may have expired. Please contact the business to rebook.
          </p>
        </div>
      </div>
    );
  }

  if (confirmed && appointment) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-sm p-8 text-center space-y-4">
          <CheckCircle className="h-12 w-12 text-green-500 mx-auto" />
          <h1 className="text-2xl font-bold">You're booked!</h1>
          <p className="text-muted-foreground">
            Your <strong>{data?.service_name}</strong> appointment at{" "}
            <strong>{data?.business_name}</strong> has been confirmed.
          </p>
          <div className="p-4 rounded-lg bg-muted/30 text-sm space-y-1">
            <div className="flex items-center gap-2 justify-center">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              {new Date(appointment.start_time).toLocaleDateString("en-CA", {
                weekday: "long", year: "numeric", month: "long", day: "numeric",
              })}
            </div>
            <div className="flex items-center gap-2 justify-center">
              <Clock className="h-4 w-4 text-muted-foreground" />
              {new Date(appointment.start_time).toLocaleTimeString("en-CA", {
                hour: "numeric", minute: "2-digit", hour12: true,
              })}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            You'll receive a confirmation message shortly.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-12">
      <div className="max-w-md mx-auto space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold">{data?.business_name}</h1>
          <p className="text-muted-foreground mt-1">Book your next appointment</p>
          {data?.service_name && (
            <p className="text-sm text-primary font-medium mt-1">{data.service_name}</p>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Available Times
          </h2>

          {(data?.slots ?? []).length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              No available slots in the next 14 days. Please contact us directly.
            </p>
          ) : (
            <div className="grid gap-2">
              {(data?.slots ?? []).map((slot) => {
                const start = new Date(slot.start);
                const isSelected = selectedSlot?.start === slot.start;

                return (
                  <button
                    key={slot.start}
                    onClick={() => setSelectedSlot(slot)}
                    className={`w-full p-4 rounded-xl border-2 text-left transition-all ${
                      isSelected
                        ? "border-primary bg-primary/5"
                        : "border-gray-200 bg-white hover:border-gray-300"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Calendar className={`h-4 w-4 ${isSelected ? "text-primary" : "text-muted-foreground"}`} />
                      <div>
                        <div className="font-medium text-sm">
                          {start.toLocaleDateString("en-CA", {
                            weekday: "long", month: "long", day: "numeric",
                          })}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {start.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", hour12: true })}
                          {" "}· {data?.duration_minutes} min
                        </div>
                      </div>
                      {isSelected && (
                        <CheckCircle className="h-4 w-4 text-primary ml-auto" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {selectedSlot && (
          <Button
            className="w-full"
            size="lg"
            onClick={confirmRebooking}
            disabled={confirming}
          >
            {confirming ? "Confirming…" : "Confirm Appointment"}
          </Button>
        )}
      </div>
    </div>
  );
}
