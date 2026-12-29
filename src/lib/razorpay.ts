import RazorpayCheckout, { type PaymentErrorData } from "react-native-razorpay";
import { PaymentApi, type RazorpayOrderResponse } from "./api";
import { RAZORPAY_KEY_ID } from "./config";
import type { Booking } from "./types";

/**
 * Booking payload sent to the backend (server computes the safe payable amount).
 * Include `kingsVideoId` when the booking originated from a KINGS video so the
 * backend can validate the link and record conversion attribution.
 */
export type RazorpayBookingPayload = Record<string, unknown> & { kingsVideoId?: string };

export interface RazorpayPayArgs {
  payload: RazorpayBookingPayload;
  description: string;
  prefill?: { name?: string; email?: string; contact?: string };
}

export interface RazorpayPayResult {
  success: boolean;
  cancelled?: boolean;
  bookingId?: string;
  booking?: Booking;
  orderId?: string;
  paymentId?: string;
  amount?: number;
  error?: string;
}

function parseCheckoutError(err: unknown): { cancelled: boolean; message: string } {
  const e = (err || {}) as PaymentErrorData & { message?: string };
  // Razorpay Android SDK uses code 0 or 2 for user-cancelled checkout.
  const cancelled = e.code === 0 || e.code === 2 || e.reason === "payment_cancelled";

  let desc = e.error?.description || e.description || e.message || "";
  if (typeof desc === "string" && desc.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(desc) as { error?: { description?: string; reason?: string }; description?: string };
      desc = parsed.error?.description || parsed.description || desc;
    } catch {
      // Keep raw description if not valid JSON.
    }
  }

  if (cancelled) {
    return {
      cancelled: true,
      message: "Payment was cancelled and your slot hold has been released.",
    };
  }
  return {
    cancelled: false,
    message: desc || "Payment could not be completed. Please try again.",
  };
}

/**
 * Server-authoritative Razorpay checkout flow:
 * 1. Create a pending booking + Razorpay order on backend (recomputes price from DB).
 * 2. Open native Razorpay Checkout with the order_id & public key_id.
 * 3. Verify payment signature & capture status on backend before confirming booking.
 */
export async function payWithRazorpay({
  payload,
  description,
  prefill,
}: RazorpayPayArgs): Promise<RazorpayPayResult> {
  let order: RazorpayOrderResponse;
  try {
    order = await PaymentApi.createOrder(payload);
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Could not start Razorpay payment.",
    };
  }

  const key = order.keyId || RAZORPAY_KEY_ID;
  const cleanPhone = (prefill?.contact || "").replace(/[^\d+]/g, "");

  let checkoutData;
  try {
    checkoutData = await RazorpayCheckout.open({
      key,
      amount: String(order.amountPaise),
      currency: order.currency || "INR",
      name: "King of Properties",
      description: description.slice(0, 255),
      order_id: order.orderId,
      prefill: {
        name: prefill?.name || "",
        email: prefill?.email || "",
        contact: cleanPhone,
      },
      notes: {
        orderId: order.orderId,
        bookingId: order.bookingId,
        receipt: order.receipt || "",
      },
      theme: { color: "#E11D48" },
    });
  } catch (err) {
    // Release the pending room/slot hold when user closes or fails checkout.
    await PaymentApi.cancelOrder(order.orderId).catch(() => {});
    const parsed = parseCheckoutError(err);
    return {
      success: false,
      cancelled: parsed.cancelled,
      orderId: order.orderId,
      error: parsed.message,
    };
  }

  const paymentId = checkoutData?.razorpay_payment_id || "";
  const orderId = checkoutData?.razorpay_order_id || order.orderId;
  const signature = checkoutData?.razorpay_signature || "";

  if (!paymentId || !signature) {
    return {
      success: false,
      orderId,
      paymentId,
      error: "Payment confirmation details were incomplete. Please check My Bookings before retrying.",
    };
  }

  try {
    const verified = await PaymentApi.verifyPayment({
      orderId,
      paymentId,
      signature,
    });
    return {
      success: true,
      bookingId: verified.booking?._id || verified.booking?.id || order.bookingId,
      booking: verified.booking,
      orderId,
      paymentId,
      amount: order.amount,
    };
  } catch (err) {
    // Do NOT cancel the order here: payment may have succeeded and the webhook will settle it.
    return {
      success: false,
      orderId,
      paymentId,
      error:
        err instanceof Error
          ? err.message
          : "Payment verification is pending. Please check My Bookings shortly.",
    };
  }
}
