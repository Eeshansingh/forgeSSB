// Test-mode copy of razorpay-webhook: uses RAZORPAY_TEST_* secrets. Only Vercel Preview calls it.
import { handler } from "../razorpay-webhook/index.ts";

Deno.serve(handler("test"));
