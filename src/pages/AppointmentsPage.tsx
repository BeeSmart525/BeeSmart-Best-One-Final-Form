import { useState } from "react";
import { useBusinessId } from "@/hooks/use-business-id";
import AppLayout from "@/components/AppLayout";
import AppointmentForm from "@/components/AppointmentForm";
import { Button } from "@/components/ui/button";
import { Plus, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useEffect } from "react";

interface Appointment {
  id: string;
  service_name: string;
  start_time: string;
  status: string;
  contacts?: { first_name: string; last_name: string } | null;
}

export default function AppointmentsPage() {
  const businessId = useBusinessId();
  const [showForm, setShowForm] = useState(false);
  const [appointments, setAppointments] = useState<Appointment[]>([]);

  useEffect(() => {
    if (!businessId) return;
    supabase
      .from("appointments")
      .select("id, service_name, start_time, status, contacts(first_name, last_name)")
      .eq("business_id", businessId)
      .order("start_time", { ascending: false })
      .limit(50)
      .then(({ data }) => setAppointments(data ?? []));
  }, [businessId, showForm]);

  if (!businessId) return null;

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold">Appointments</h1>
          <Button onClick={() => setShowForm(!showForm)}>
            {showForm ? <><X className="h-4 w-4 mr-2" />Cancel</> : <><Plus className="h-4 w-4 mr-2" />New Appointment</>}
          </Button>
        </div>

        {showForm && (
          <div className="max-w-lg border rounded-xl p-5 bg-white shadow-sm">
            <AppointmentForm
              businessId={businessId}
              onSaved={() => setShowForm(false)}
              onCancel={() => setShowForm(false)}
            />
          </div>
        )}

        <div className="rounded-lg border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="px-4 py-2 text-left">Client</th>
                <th className="px-4 py-2 text-left">Service</th>
                <th className="px-4 py-2 text-left">Date & Time</th>
                <th className="px-4 py-2 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {appointments.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    No appointments yet. Create your first one above.
                  </td>
                </tr>
              ) : appointments.map((a) => (
                <tr key={a.id} className="hover:bg-muted/20">
                  <td className="px-4 py-2 font-medium">
                    {a.contacts ? `${a.contacts.first_name} ${a.contacts.last_name}` : "—"}
                  </td>
                  <td className="px-4 py-2">{a.service_name}</td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {new Date(a.start_time).toLocaleString("en-CA", {
                      month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
                    })}
                  </td>
                  <td className="px-4 py-2 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      a.status === "completed" ? "bg-green-100 text-green-700" :
                      a.status === "no_show"   ? "bg-red-100 text-red-700" :
                      a.status === "cancelled" ? "bg-gray-100 text-gray-600" :
                      "bg-blue-100 text-blue-700"
                    }`}>
                      {a.status.replace("_", " ")}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
}
