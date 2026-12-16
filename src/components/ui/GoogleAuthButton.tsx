import React, { useState } from "react";
import { Alert, Image, StyleSheet, ViewStyle } from "react-native";
import { useAuth } from "../../auth/AuthProvider";
import { isGoogleSignInCancelled } from "../../auth/googleSignin";
import { ApiError } from "../../lib/client";
import type { ApiUser } from "../../lib/types";
import { useTheme } from "../../theme/ThemeProvider";
import { Button } from "./Button";

interface Props {
  label?: string;
  disabled?: boolean;
  onSuccess?: (user: ApiUser) => void;
  onLoadingChange?: (loading: boolean) => void;
  style?: ViewStyle;
}

/** Shared "Continue with Google" button used across auth and guest entry points. */
export function GoogleAuthButton({
  label = "Continue with Google",
  disabled = false,
  onSuccess,
  onLoadingChange,
  style,
}: Props) {
  const { colors } = useTheme();
  const { signInWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);

  const handlePress = async () => {
    setLoading(true);
    onLoadingChange?.(true);
    try {
      const user = await signInWithGoogle();
      if (user) {
        onSuccess?.(user);
      }
    } catch (err) {
      if (isGoogleSignInCancelled(err)) {
        return;
      }
      const msg =
        err instanceof ApiError
          ? err.message
          : (err as { message?: string })?.message ||
            "Google sign in failed. Please try again.";
      Alert.alert("Google Sign-In failed", msg);
    } finally {
      setLoading(false);
      onLoadingChange?.(false);
    }
  };

  return (
    <Button
      label={label}
      variant="ghost"
      icon={
        <Image
          source={require("../../assets/google_g.png")}
          style={styles.googleIcon}
        />
      }
      loading={loading}
      disabled={disabled || loading}
      onPress={handlePress}
      style={{
        backgroundColor: colors.surface,
        borderRadius: 14,
        height: 52,
        borderWidth: 1.5,
        borderColor: colors.border,
        ...style,
      }}
      labelStyle={{ color: colors.text }}
    />
  );
}

const styles = StyleSheet.create({
  googleIcon: { width: 20, height: 20 },
});
