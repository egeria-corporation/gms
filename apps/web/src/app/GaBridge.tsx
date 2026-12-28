// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { env } from "../env.ts";
import { startGa4 } from "../lib/ga4.ts";

/**
 * Starts Google Analytics once and sends a page view on the first load and on every client-side
 * route change. Renders nothing, and does nothing unless a measurement id is configured outside
 * mock mode. The apply widget does not mount this bridge.
 */
export function GaBridge() {
  const location = useLocation();
  const analytics = useRef<ReturnType<typeof startGa4> | undefined>(undefined);
  if (analytics.current === undefined) analytics.current = startGa4({ measurementId: env.ga4MeasurementId, useMocks: env.useMocks });

  useEffect(() => {
    analytics.current?.pageView(window.location.href, document.title);
  }, [location.pathname, location.search, location.hash]);
  return null;
}
