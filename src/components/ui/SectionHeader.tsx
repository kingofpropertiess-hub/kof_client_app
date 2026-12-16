import React from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";
import { Pressable } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { fonts, useTheme } from "../../theme/ThemeProvider";

interface Props {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: ViewStyle;
}

export function SectionHeader({ title, subtitle, actionLabel, onAction, style }: Props) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, style]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, { color: colors.text }]} allowFontScaling={false}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.sub, { color: colors.textMuted }]} allowFontScaling={false}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={8} style={styles.link}>
          <Text style={[styles.linkText, { color: colors.primary }]} allowFontScaling={false}>
            {actionLabel}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", marginBottom: 10, marginTop: 2 },
  title: { fontSize: 16.5, fontFamily: fonts.medium, fontWeight: "800", letterSpacing: -0.2, includeFontPadding: false },
  sub: { fontSize: 12, fontFamily: fonts.regular, marginTop: 2, includeFontPadding: false },
  link: { flexDirection: "row", alignItems: "center", gap: 2 },
  linkText: { fontSize: 13, fontFamily: fonts.medium, fontWeight: "700", includeFontPadding: false },
});
