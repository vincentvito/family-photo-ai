"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PricingPackId } from "@/lib/pricing-packs";
import { getCheckoutDestination } from "@/lib/checkout-client";

// A preview can have several checkout controls (keep, export, and lightbox).
// Only one request for that preview may be in flight in this browser tab.
const pendingPreviewCheckouts = new Set<string>();

export default function CheckoutButton({
  packId,
  planId,
  unlockGenerationId,
  gift = false,
  children,
  className,
  pendingLabel = "Opening checkout...",
  onError,
  disabled = false,
  autoStart = false,
  onPendingChange,
  stopPropagation = false,
}: {
  packId?: PricingPackId;
  planId?: string;
  unlockGenerationId?: string;
  gift?: boolean;
  children: React.ReactNode;
  className: string;
  pendingLabel?: string;
  onError?: (message: string) => void;
  disabled?: boolean;
  autoStart?: boolean;
  onPendingChange?: (pending: boolean) => void;
  stopPropagation?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const autoStarted = useRef(false);

  const startCheckout = useCallback(async () => {
    if (disabled || inFlight.current) return;
    if (unlockGenerationId && pendingPreviewCheckouts.has(unlockGenerationId)) return;
    if (unlockGenerationId) pendingPreviewCheckouts.add(unlockGenerationId);
    inFlight.current = true;
    setPending(true);
    onPendingChange?.(true);
    setError(null);
    onError?.("");

    const finish = () => {
      if (unlockGenerationId) pendingPreviewCheckouts.delete(unlockGenerationId);
      inFlight.current = false;
      setPending(false);
      onPendingChange?.(false);
    };

    try {
      const url = await getCheckoutDestination(
        { packId, planId, unlockGenerationId, gift },
        window.location.pathname,
      );
      window.location.assign(url);
      window.setTimeout(finish, 1000);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Checkout could not start. Please try again.";
      setError(message);
      onError?.(message);
      finish();
    }
  }, [disabled, gift, onError, onPendingChange, packId, planId, unlockGenerationId]);

  useEffect(() => {
    if (!autoStart || disabled || autoStarted.current) return;
    autoStarted.current = true;
    void startCheckout();
  }, [autoStart, disabled, startCheckout]);

  return (
    <>
      <button
        type="button"
        onClick={(event) => {
          if (stopPropagation) event.stopPropagation();
          void startCheckout();
        }}
        disabled={pending || disabled}
        aria-busy={pending}
        className={className}
      >
        {pending ? pendingLabel : children}
      </button>
      {error && !onError && (
        <p role="alert" className="mt-3 text-sm text-[color:var(--color-coral-deep)]">
          {error}
        </p>
      )}
    </>
  );
}
