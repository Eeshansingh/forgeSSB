// Razorpay webhook (event: payment.captured). Grants the plan even if the browser closed
// before verify-payment ran. Deploy with --no-verify-jwt: Razorpay signs the body instead.
import { env, grantFromOrder, hmacHex, json, sameSig, type Mode } from "../_shared/razorpay.ts";

export const handler = (mode: Mode) => async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const raw = await req.text();
  const expected = await hmacHex(env(mode, "WEBHOOK_SECRET"), raw);
  const given = req.headers.get("x-razorpay-signature") ?? "";
  if (!sameSig(expected, given)) {
    // Never logs the secret: only whether a signature came and how long the secret is.
    console.error("[razorpay-webhook] bad signature", { header: given.length > 0, secretLength: env(mode, "WEBHOOK_SECRET").length });
    return json({ error: "bad_signature" }, 400);
  }

  try {
    const event = JSON.parse(raw) as {
      event: string;
      payload?: { payment?: { entity?: { id: string; order_id: string } } };
    };
    if (event.event !== "payment.captured") return json({ ignored: event.event });
    const p = event.payload?.payment?.entity;
    if (!p?.order_id) return json({ ignored: "no order" });
    await grantFromOrder(mode, p.order_id, p.id);
    return json({ ok: true });
  } catch (err) {
    console.error("[razorpay-webhook]", err instanceof Error ? err.message : err);
    return json({ error: "failed" }, 500); // Razorpay retries
  }
};

if (import.meta.main) Deno.serve(handler("live"));
