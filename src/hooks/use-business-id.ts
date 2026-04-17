import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/**
 * Returns the first business_id owned by the current user.
 * Stores the result in localStorage so the app shell can access it quickly.
 */
export function useBusinessId(): string | null {
  const [businessId, setBusinessId] = useState<string | null>(
    () => localStorage.getItem("bee_business_id")
  );

  useEffect(() => {
    if (businessId) return;

    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const { data } = await supabase
        .from("businesses")
        .select("id")
        .eq("owner_id", user.id)
        .limit(1)
        .single();

      if (data?.id) {
        localStorage.setItem("bee_business_id", data.id);
        setBusinessId(data.id);
      }
    });
  }, []);

  return businessId;
}
