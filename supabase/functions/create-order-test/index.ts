// Test-mode copy of create-order: uses RAZORPAY_TEST_* secrets. Only Vercel Preview calls it.
import { handler } from "../create-order/index.ts";

Deno.serve(handler("test"));
