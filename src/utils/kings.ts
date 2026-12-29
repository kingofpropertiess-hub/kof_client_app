/**
 * Shared constants + tiny helpers for the KINGS screens.
 * No dummy data here — everything in the UI comes from API responses;
 * these are labels, mappings and formatters only.
 */

export interface KingsFeedTab {
  label: string;
  type: string;
}

/** Horizontally scrollable feed tabs → `type` query param on GET /kings/feed. */
export const KINGS_FEED_TABS: KingsFeedTab[] = [
  { label: "For You", type: "foryou" },
  { label: "Following", type: "following" },
  { label: "Nearby", type: "nearby" },
  { label: "Trending", type: "trending" },
  { label: "Sale", type: "sale" },
  { label: "Hotels & Villas", type: "hotels_villas" },
  { label: "Rental", type: "rental" },
  { label: "PG & Rooms", type: "pg_rooms" },
  { label: "Style", type: "style" },
];

/** Upload categories (server-enforced CTA rules per category). */
export const KINGS_CATEGORIES: { key: string; label: string }[] = [
  { key: "sale", label: "Property Sale" },
  { key: "hotels_villas", label: "Hotels & Villas" },
  { key: "rental", label: "Rental" },
  { key: "pg_rooms", label: "PG & Rooms" },
  { key: "style", label: "Style" },
];

export const KINGS_VISIBILITIES: { key: string; label: string }[] = [
  { key: "public", label: "Public" },
  { key: "followers", label: "Followers" },
  { key: "private", label: "Private" },
];

/** Server-side CTA actions that open the enquiry sheet instead of navigating. */
export const KINGS_ENQUIRY_CTAS = [
  "send_enquiry",
  "contact_seller",
  "contact_owner",
  "contact_provider",
];

/** Human labels for the CTA pill on a video. */
export function ctaLabel(action?: string | null): string | null {
  if (!action) return null;
  switch (action) {
    case "book_now":
      return "Book Now";
    case "check_availability":
      return "Check Availability";
    case "view_details":
      return "View Details";
    case "view_property":
      return "View Property";
    case "send_enquiry":
      return "Send Enquiry";
    case "contact_seller":
      return "Contact Seller";
    case "contact_owner":
      return "Contact Owner";
    case "contact_provider":
      return "Contact Provider";
    case "contact_designer":
      return "Contact Designer";
    case "view_portfolio":
      return "View Portfolio";
    case "request_consultation":
      return "Request Consultation";
    default:
      return action.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
  }
}

/** Compact counts: 940 → "940", 12500 → "12.5k", 3400000 → "3.4M". */
export function compactCount(n?: number): string {
  if (n === undefined || n === null || isNaN(n)) return "0";
  if (n >= 1000000) return `${(n / 1000000).toFixed(n >= 10000000 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}k`;
  return String(n);
}

/** "just now" / "5m" / "3h" / "2d" / "12 Mar". */
export function timeAgo(iso?: string): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (isNaN(t)) return "";
  const diff = Date.now() - t;
  if (diff < 60000) return "now";
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Clock time for chat bubbles ("10:42 AM"). */
export function clockTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

/** Moderation status → pill styling (labels come from the server status). */
export function moderationPill(status?: string): { label: string; color: string; bg: string } {
  switch ((status || "").toLowerCase()) {
    case "published":
    case "live":
      return { label: "Live", color: "#0E9F6E", bg: "rgba(14,159,110,0.14)" };
    case "draft":
      return { label: "Draft", color: "#6C757D", bg: "rgba(108,117,125,0.14)" };
    case "processing":
      return { label: "Processing", color: "#2563EB", bg: "rgba(37,99,235,0.14)" };
    case "under_review":
      return { label: "In review", color: "#D97706", bg: "rgba(217,119,6,0.14)" };
    case "rejected":
      return { label: "Rejected", color: "#DC2626", bg: "rgba(220,38,38,0.14)" };
    case "removed":
      return { label: "Removed", color: "#6C757D", bg: "rgba(108,117,125,0.14)" };
    default:
      return { label: status || "Unknown", color: "#6C757D", bg: "rgba(108,117,125,0.14)" };
  }
}

/** Report reasons offered in the "more" menus (server stores the string as-is). */
export const KINGS_REPORT_REASONS = [
  "Spam or misleading",
  "Scam or fraud",
  "Nudity or sexual content",
  "Violence or dangerous",
  "Harassment or bullying",
  "Intellectual property",
  "Something else",
];
