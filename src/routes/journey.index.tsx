import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase, getUserPurchase } from "@/lib/supabase";

// /journey on its own had no page and rendered blank. Send people where the
// "My Journey" button does: the dashboard for Journey buyers, pricing for everyone else.
export const Route = createFileRoute("/journey/")({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    const plan = data.user ? await getUserPurchase(data.user.id) : null;
    throw redirect({ to: plan === "journey" ? "/journey/dashboard" : "/pricing", replace: true });
  },
  component: () => null,
});
