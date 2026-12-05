// Shared Razorpay helpers for create-order, verify-payment and razorpay-webhook.
// Prices live here, on the server. The browser only names a plan.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const PLANS = { practice: 10000, journey: 30000 } as const; // paise
export type Plan = keyof typeof PLANS;
export const isPlan = (p: unknown): p is Plan => typeof p === "string" && Object.hasOwn(PLANS, p);

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// "test" functions (create-order-test etc.) read RAZORPAY_TEST_* secrets, so test keys
// never reach the functions production calls.
export type Mode = "live" | "test";
export const env = (mode: Mode, name: "KEY_ID" | "KEY_SECRET" | "WEBHOOK_SECRET") =>
  Deno.env.get(mode === "test" ? `RAZORPAY_TEST_${name}` : `RAZORPAY_${name}`)?.trim() ?? "";

function basicAuth(mode: Mode) {
  return "Basic " + btoa(`${env(mode, "KEY_ID")}:${env(mode, "KEY_SECRET")}`);
}

export async function razorpay<T>(mode: Mode, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    ...init,
    headers: { Authorization: basicAuth(mode), "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error(`razorpay ${path} ${res.status}`);
  return (await res.json()) as T;
}

export async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Constant-time compare for hex signatures.
export function sameSig(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const admin = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

type Order = { id: string; amount: number; currency: string; status: string; notes?: { user_id?: string; plan?: string } };

// The single place paid access is granted. Reads the plan, price and buyer from the
// order Razorpay holds (set by create-order), never from the browser. Safe to call twice
// for the same order: verify-payment and the webhook can both arrive.
export async function grantFromOrder(mode: Mode, orderId: string, paymentId: string): Promise<{ user_id: string; plan: Plan }> {
  const order = await razorpay<Order>(mode, `/orders/${encodeURIComponent(orderId)}`);
  const plan = order.notes?.plan;
  const userId = order.notes?.user_id;
  if (!isPlan(plan) || !userId) throw new Error("order has no plan or user");
  if (order.currency !== "INR" || order.amount !== PLANS[plan]) throw new Error("order amount does not match plan");
  const { error } = await admin()
    .from("purchases")
    .upsert(
      {
        user_id: userId,
        plan,
        amount_paise: order.amount,
        status: "active",
        razorpay_order_id: order.id,
        razorpay_payment_id: paymentId,
      },
      { onConflict: "razorpay_order_id", ignoreDuplicates: true },
    );
  if (error) throw new Error(error.message);
  return { user_id: userId, plan };
}
