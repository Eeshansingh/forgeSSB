// Creates a Razorpay order for the signed-in user. The price comes from PLANS, and the
// user id and plan are stored on the order so verify-payment and the webhook can trust them.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, env, isPlan, json, PLANS, razorpay, type Mode } from "../_shared/razorpay.ts";

export const handler = (mode: Mode) => async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "unauthorized" }, 401);
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);

    const { plan } = (await req.json().catch(() => ({}))) as { plan?: unknown };
    if (!isPlan(plan)) return json({ error: "unknown_plan" }, 400);

    const order = await razorpay<{ id: string; amount: number }>(mode, "/orders", {
      method: "POST",
      body: JSON.stringify({
        amount: PLANS[plan],
        currency: "INR",
        receipt: `rcpt_${user.id.slice(0, 8)}_${Date.now()}`,
        notes: { user_id: user.id, plan },
      }),
    });
    return json({ order_id: order.id, amount: order.amount, key_id: env(mode, "KEY_ID") });
  } catch (err) {
    console.error("[create-order]", err instanceof Error ? err.message : err);
    return json({ error: "order_failed" }, 502);
  }
};

if (import.meta.main) Deno.serve(handler("live"));
