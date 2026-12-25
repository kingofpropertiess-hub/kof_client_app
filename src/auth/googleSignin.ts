/**
 * Lazy, crash-safe loader for the Google Sign-in native module.
 *
 * `@react-native-google-signin/google-signin` calls `TurboModuleRegistry.getEnforcing`
 * at import time, which throws an Invariant Violation when the native side isn't
 * present in the installed APK (e.g. a debug build made before the dependency was
 * linked). Importing this wrapper is always safe — `googleSignin` is `null` when
 * the native module is unavailable, and callers degrade gracefully.
 */

export interface GoogleSigninUser {
  id: string;
  email: string;
  name?: string | null;
  photo?: string | null;
  givenName?: string | null;
  familyName?: string | null;
}

export interface GoogleSigninModuleShape {
  GoogleSignin: {
    configure: (opts: { webClientId?: string; offlineAccess?: boolean; scopes?: string[] }) => void;
    hasPlayServices: (opts?: { showPlayServicesUpdateDialog?: boolean }) => Promise<boolean>;
    // v13+ resolves { type: "success", data } | { type: "cancelled" }
    signIn: () => Promise<
      | {
          type: "success";
          data: {
            idToken?: string | null;
            serverAuthCode?: string | null;
            user: GoogleSigninUser;
          };
        }
      | { type: "cancelled"; data?: null }
    >;
    getTokens?: () => Promise<{ idToken: string; accessToken: string }>;
    hasPreviousSignIn?: () => boolean;
    signOut: () => Promise<null | boolean>;
    revokeAccess?: () => Promise<null | boolean>;
    getCurrentUser: () => unknown;
  };
  statusCodes: {
    SIGN_IN_CANCELLED: string | number;
    IN_PROGRESS: string | number;
    PLAY_SERVICES_NOT_AVAILABLE: string | number;
    SIGN_IN_REQUIRED?: string | number;
  };
  isErrorWithCode: (error: unknown) => boolean;
}

/**
 * Thrown when the user dismisses the Google account picker.
 * Auth screens check for this error so cancelling doesn't surface a failure alert.
 */
export class GoogleSignInCancelledError extends Error {
  readonly isCancelled = true;
  constructor(message = "Google sign in was cancelled.") {
    super(message);
    this.name = "GoogleSignInCancelledError";
  }
}

export function isGoogleSignInCancelled(err: unknown): boolean {
  return (
    err instanceof GoogleSignInCancelledError ||
    (typeof err === "object" && err !== null && (err as { isCancelled?: boolean }).isCancelled === true)
  );
}

// Fallback Web Client ID from the shared King of Properties Firebase project (kingofproperties-6d3dd).
const FALLBACK_GOOGLE_WEB_CLIENT_ID =
  "750980990084-gd375s393o0b2g48skqg3mgf8t7g4l5d.apps.googleusercontent.com";

interface GoogleServicesConfig {
  client?: Array<{
    client_info?: { android_client_info?: { package_name?: string } };
    oauth_client?: Array<{ client_id?: string; client_type?: number }>;
    services?: {
      appinvite_service?: {
        other_platform_oauth_client?: Array<{ client_id?: string; client_type?: number }>;
      };
    };
  }>;
}

/**
 * Resolves the Web OAuth Client ID (client_type === 3) from android/app/google-services.json
 * when configured in Firebase, falling back to the shared backend Web Client ID otherwise.
 */
export function getGoogleWebClientId(): string {
  try {
    const gs = require("../../android/app/google-services.json") as GoogleServicesConfig;
    const clients = gs?.client || [];
    const androidClient =
      clients.find(c => c.client_info?.android_client_info?.package_name === "com.kingofproperties") ||
      clients[0];

    const webFromOAuth = androidClient?.oauth_client?.find(o => o.client_type === 3 && o.client_id)?.client_id;
    if (webFromOAuth) return webFromOAuth;

    const webFromInvite = androidClient?.services?.appinvite_service?.other_platform_oauth_client?.find(
      o => o.client_type === 3 && o.client_id
    )?.client_id;
    if (webFromInvite) return webFromInvite;
  } catch {
    // google-services.json absent or unreadable — fall back cleanly.
  }
  return FALLBACK_GOOGLE_WEB_CLIENT_ID;
}

let loaded: GoogleSigninModuleShape | null = null;
try {
  const mod = require("@react-native-google-signin/google-signin");
  // The JS package can exist without its native counterpart — verify the shape.
  loaded = mod?.GoogleSignin ? (mod as GoogleSigninModuleShape) : null;
} catch {
  loaded = null;
}

export const googleSignin = loaded;
