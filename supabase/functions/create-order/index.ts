// Creates a Razorpay order for the signed-in user. The price comes from PLANS, and the
// user id and plan are stored on the order so verify-payment and the webhook can trust them.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, isPlan, json, PLANS, razorpay } from "../_shared/razorpay.ts";

Deno.serve(async (req) => {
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

    const order = await razorpay<{ id: string; amount: number }>("/orders", {
      method: "POST",
      body: JSON.stringify({
        amount: PLANS[plan],
        currency: "INR",
        receipt: `rcpt_${user.id.slice(0, 8)}_${Date.now()}`,
        notes: { user_id: user.id, plan },
      }),
    });
    return json({ order_id: order.id, amount: order.amount, key_id: Deno.env.get("RAZORPAY_KEY_ID") });
  } catch (err) {
    console.error("[create-order]", err instanceof Error ? err.message : err);
    return json({ error: "order_failed" }, 502);
  }
});
