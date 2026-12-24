declare module "react-native-razorpay" {
  export type RazorpayOptions = {
    key: string;
    amount: number | string;
    currency?: string;
    name?: string;
    description?: string;
    image?: string;
    order_id?: string;
    prefill?: {
      name?: string;
      email?: string;
      contact?: string;
    };
    notes?: Record<string, string>;
    theme?: {
      color?: string;
      hide_topbar?: boolean;
    };
    timeout?: number;
    [key: string]: unknown;
  };

  export type PaymentSuccessData = {
    razorpay_payment_id: string;
    razorpay_order_id?: string;
    razorpay_signature?: string;
    [key: string]: unknown;
  };

  export type PaymentErrorData = {
    code?: number;
    description?: string;
    source?: string;
    step?: string;
    reason?: string;
    error?: {
      code?: string;
      description?: string;
      reason?: string;
      [key: string]: unknown;
    };
    metadata?: {
      order_id?: string;
      payment_id?: string;
      [key: string]: unknown;
    };
  };

  class RazorpayCheckout {
    static open(options: RazorpayOptions): Promise<PaymentSuccessData>;
  }

  export default RazorpayCheckout;
}
