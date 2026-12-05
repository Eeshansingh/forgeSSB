import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { getRouter } from "./router";
import "./styles.css";
import posthog from 'posthog-js'

posthog.init('phc_yZbHJMyGfKMNeLR7Gggqcj4X52od62YjctTUaKVh5ncf', {
  api_host: 'https://app.posthog.com',
  capture_pageview: true,
  // Results and interview pages show answers as text: keep page text out of clicks and recordings.
  mask_all_text: true,
  session_recording: { maskAllInputs: true, maskTextSelector: '*' },
  loaded: (posthog) => {
    if (import.meta.env.DEV) posthog.opt_out_capturing()
  }
})

const router = getRouter();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);