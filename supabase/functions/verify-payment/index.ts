// Called by the browser after checkout. Checks Razorpay's signature, then grants the plan
// stored on the order. The browser's claimed plan is ignored.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, grantFromOrder, hmacHex, json, sameSig } from "../_shared/razorpay.ts";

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

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const orderId = String(body.razorpay_order_id ?? "");
    const paymentId = String(body.razorpay_payment_id ?? "");
    const signature = String(body.razorpay_signature ?? "");
    if (!orderId || !paymentId || !signature) return json({ error: "missing_fields" }, 400);

    const expected = await hmacHex(Deno.env.get("RAZORPAY_KEY_SECRET")!, `${orderId}|${paymentId}`);
    if (!sameSig(expected, signature)) return json({ error: "bad_signature" }, 400);

    const granted = await grantFromOrder(orderId, paymentId);
    if (granted.user_id !== user.id) return json({ error: "not_your_order" }, 403);
    return json({ success: true, plan: granted.plan });
  } catch (err) {
    console.error("[verify-payment]", err instanceof Error ? err.message : err);
    return json({ error: "verify_failed" }, 500);
  }
});
