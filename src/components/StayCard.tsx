import React from "react";
import { Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { fonts, useTheme } from "../theme/ThemeProvider";
import { SmartImage } from "./ui/SmartImage";
import { compactPrice } from "../utils/format";
import type { Stay } from "../lib/types";

interface Props {
  stay: Stay;
  horizontal?: boolean;
  style?: ViewStyle;
  onPress?: () => void;
}

/** Card for hourly hotels / villas (stays), mirroring PropertyCard's design. */
export function StayCard({ stay, horizontal, style, onPress }: Props) {
  const { colors } = useTheme();
  const img = stay.images?.length ? stay.images[0] : undefined;
  const title = stay.name || (stay as unknown as { title?: string }).title || "Stay";
  const type = stay.type || stay.category || "Stay";
  const price = stay.price ?? stay.pricePerHour ?? stay.startingRate;
  const priceLabel = stay.priceLabel || (price ? compactPrice(price, undefined, " / hr") : "Price on request");

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${title} details`}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        horizontal ? { width: 238, marginRight: 12 } : { flex: 1 },
        style,
      ]}
    >
      <View>
        <SmartImage uri={img} label={type} style={horizontal ? styles.imgHoriz : styles.img} />
        <View style={styles.top}>
          {stay.isVerified ? (
            <View style={[styles.pill, { backgroundColor: "rgba(14,159,110,0.92)" }]}>
              <Ionicons name="shield-checkmark" size={10} color="#fff" />
              <Text style={styles.pillText} allowFontScaling={false}>Verified</Text>
            </View>
          ) : null}
          <View style={[styles.pill, { backgroundColor: "rgba(225,29,72,0.92)" }]}>
            <Ionicons name="time" size={10} color="#fff" />
            <Text style={styles.pillText} allowFontScaling={false}>Hourly</Text>
          </View>
        </View>
      </View>

      <View style={styles.body}>
        <Text style={[styles.price, { color: colors.primary }]} numberOfLines={1} allowFontScaling={false}>
          {priceLabel}
        </Text>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1} allowFontScaling={false}>
          {title}
        </Text>
        <View style={styles.locRow}>
          <Ionicons name="location-sharp" size={12} color={colors.textMuted} />
          <Text style={[styles.loc, { color: colors.textMuted }]} numberOfLines={1} allowFontScaling={false}>
            {[stay.location, stay.city].filter(Boolean).join(", ")}
          </Text>
        </View>
        {stay.rating ? (
          <View style={[styles.rating, { backgroundColor: colors.chipBg }]}>
            <Ionicons name="star" size={11} color={colors.warning} />
            <Text style={[styles.ratingText, { color: colors.text }]} allowFontScaling={false}>{stay.rating}</Text>
            <Text style={[styles.typeText, { color: colors.textMuted }]} numberOfLines={1} allowFontScaling={false}>
              {type}
            </Text>
          </View>
        ) : (
          <View style={[styles.rating, { backgroundColor: colors.chipBg }]}>
            <Text style={[styles.typeText, { color: colors.textMuted }]} numberOfLines={1} allowFontScaling={false}>
              {type}
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#0F172A",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  img: { height: 116, width: "100%" },
  imgHoriz: { height: 128, width: "100%" },
  top: { position: "absolute", top: 8, left: 8, flexDirection: "row", gap: 4 },
  pill: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999 },
  pillText: { color: "#fff", fontSize: 9.5, fontFamily: fonts.medium, fontWeight: "800", includeFontPadding: false },
  body: { padding: 10, gap: 4 },
  price: { fontSize: 15, fontFamily: fonts.bold, fontWeight: "800", includeFontPadding: false },
  title: { fontSize: 13.5, fontFamily: fonts.medium, fontWeight: "700", includeFontPadding: false },
  locRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  loc: { fontSize: 11.5, fontFamily: fonts.regular, flexShrink: 1, includeFontPadding: false },
  rating: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, alignSelf: "flex-start", marginTop: 2 },
  ratingText: { fontSize: 10.5, fontFamily: fonts.medium, fontWeight: "800", includeFontPadding: false },
  typeText: { fontSize: 10.5, fontFamily: fonts.medium, fontWeight: "600", includeFontPadding: false },
});
