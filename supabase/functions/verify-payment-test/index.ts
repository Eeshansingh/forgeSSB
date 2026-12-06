// Test-mode copy of verify-payment: uses RAZORPAY_TEST_* secrets. Only Vercel Preview calls it.
import { handler } from "../verify-payment/index.ts";

Deno.serve(handler("test"));
