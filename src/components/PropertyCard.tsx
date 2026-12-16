import React from "react";
import { Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { fonts, useTheme } from "../theme/ThemeProvider";
import { SmartImage } from "./ui/SmartImage";
import { useWishlist } from "../context/WishlistProvider";
import { useAuthGate } from "../auth/useAuthGate";
import { compactPrice, normalizeId } from "../utils/format";
import type { Property } from "../lib/types";

interface Props {
  property: Property;
  horizontal?: boolean;
  style?: ViewStyle;
  onPress?: () => void;
}

export function PropertyCard({ property, horizontal, style, onPress }: Props) {
  const { colors } = useTheme();
  const { has, toggle } = useWishlist();
  const requireAuth = useAuthGate();
  const saved = has(property._id || property.id);
  const img = property.images?.length ? property.images[0] : property.image;

  const facts = [
    property.bhk ? `${property.bhk} BHK` : property.type,
    property.area || (property.areaSize ? `${property.areaSize} sq.ft` : ""),
    horizontal ? property.furnishing || "" : "",
  ]
    .filter(Boolean)
    .slice(0, horizontal ? 3 : 2);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={property.title}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        horizontal ? { width: 244, marginRight: 12 } : { flex: 1 },
        style,
      ]}
    >
      <View>
        <SmartImage
          uri={img}
          label={property.type || "Property"}
          style={horizontal ? styles.imgHoriz : styles.img}
        />
        <View style={styles.top}>
          {property.isVerified ? (
            <View style={[styles.pill, { backgroundColor: "rgba(14,159,110,0.92)" }]}>
              <Ionicons name="shield-checkmark" size={10} color="#fff" />
              <Text style={styles.pillText} allowFontScaling={false}>Verified</Text>
            </View>
          ) : null}
          {property.isFeatured ? (
            <View style={[styles.pill, { backgroundColor: "rgba(225,29,72,0.92)" }]}>
              <Ionicons name="star" size={10} color="#fff" />
              <Text style={styles.pillText} allowFontScaling={false}>Featured</Text>
            </View>
          ) : null}
        </View>
        <Pressable
          onPress={e => {
            e?.stopPropagation?.();
            if (!requireAuth("Sign in to save this property to your wishlist.")) return;
            void toggle(property._id || property.id);
          }}
          onPressIn={e => e.stopPropagation()}
          style={[styles.heart, { backgroundColor: colors.surface }]}
          accessibilityLabel={saved ? "Remove from wishlist" : "Save to wishlist"}
        >
          <Ionicons
            name={saved ? "heart" : "heart-outline"}
            size={16}
            color={saved ? colors.primary : colors.textMuted}
          />
        </Pressable>
      </View>

      <View style={styles.body}>
        <Text style={[styles.price, { color: colors.primary }]} numberOfLines={1} allowFontScaling={false}>
          {
            property.purpose?.includes("rent") || property.listingType === "TO_LET"
              ? property.monthlyRent
                ? `₹${property.monthlyRent.toLocaleString("en-IN")}/mo`
                : compactPrice(property.price, property.priceLabel, "/mo")
              : compactPrice(property.price, property.priceLabel)
          }
        </Text>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1} allowFontScaling={false}>
          {property.title}
        </Text>
        <View style={styles.locRow}>
          <Ionicons name="location-sharp" size={12} color={colors.textMuted} />
          <Text style={[styles.loc, { color: colors.textMuted }]} numberOfLines={1} allowFontScaling={false}>
            {property.locality ? `${property.locality}, ` : ""}
            {property.city || property.location}
          </Text>
        </View>
        <View style={styles.facts}>
          {facts.map((f, i) => (
            <View key={i} style={[styles.fact, { backgroundColor: colors.chipBg }]}>
              <Text style={[styles.factText, { color: colors.text }]} numberOfLines={1} allowFontScaling={false}>
                {f}
              </Text>
            </View>
          ))}
        </View>
        {property.isZeroBrokerage || property.brokerage === "No Brokerage" ? (
          <Text style={[styles.brokerage, { color: colors.success }]} allowFontScaling={false}>
            No Brokerage
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

// note: keep id normalization import used
void normalizeId;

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
  heart: {
    position: "absolute",
    top: 7,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 6,
    elevation: 3,
  },
  body: { padding: 10, gap: 4 },
  price: { fontSize: 15, fontFamily: fonts.bold, fontWeight: "800", includeFontPadding: false },
  title: { fontSize: 13.5, fontFamily: fonts.medium, fontWeight: "700", includeFontPadding: false },
  locRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  loc: { fontSize: 11.5, fontFamily: fonts.regular, flexShrink: 1, includeFontPadding: false },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 2 },
  fact: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  factText: { fontSize: 10.5, fontFamily: fonts.medium, fontWeight: "600", includeFontPadding: false },
  brokerage: { fontSize: 11, fontFamily: fonts.medium, fontWeight: "700", marginTop: 1, includeFontPadding: false },
});
