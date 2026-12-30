import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { fonts, topInset, useTheme } from "../../theme/ThemeProvider";
import { PropertyApi, StayApi } from "../../lib/api";
import type { Property, Stay } from "../../lib/types";
import { PropertyCard } from "../../components/PropertyCard";
import { StayCard } from "../../components/StayCard";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { SmartImage } from "../../components/ui/SmartImage";
import { PropertyCardSkeleton } from "../../components/ui/Skeleton";

/** City artwork mirrors the web app's "Explore Cities" rail. */
const CITIES: { name: string; image: string }[] = [
  { name: "Udaipur", image: "https://images.unsplash.com/photo-1615836245337-f5b9b2303f10?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&q=80" },
  { name: "Goa", image: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&q=80" },
  { name: "Jaipur", image: "https://images.unsplash.com/photo-1599661046289-e31897846e41?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&q=80" },
  { name: "Ahmedabad", image: "https://images.unsplash.com/photo-1596176530529-78163a4f7af2?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&q=80" },
  { name: "Mumbai", image: "https://images.unsplash.com/photo-1570168007204-dfb528c6958f?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&q=80" },
  { name: "Delhi", image: "https://images.unsplash.com/photo-1587474260584-136574528ed5?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&q=80" },
  { name: "Bangalore", image: "https://images.unsplash.com/photo-1596176530529-78163a4f7af2?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&q=80" },
  { name: "Hyderabad", image: "https://images.unsplash.com/photo-1605379399642-870262d3d051?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&q=80" },
];

type Mode = "all" | "tolet" | "stays";

const CATEGORIES: { key: Mode; label: string; icon: string }[] = [
  { key: "all", label: "All", icon: "grid-outline" },
  { key: "tolet", label: "To-Let Homes", icon: "home-outline" },
  { key: "stays", label: "Hotels / Villas", icon: "bed-outline" },
];

const LIST_TITLES: Record<Mode, { title: string; subtitle: string }> = {
  all: { title: "Explore All Listings", subtitle: "Verified rental homes, hotels & private villas" },
  tolet: { title: "To-Let Rental Homes", subtitle: "Zero-brokerage homes & apartments" },
  stays: { title: "Hotels & Villas", subtitle: "Hourly stays, private villas & partner hotels" },
};

const isToLet = (p: Property) =>
  (p.listingType || "").toUpperCase().includes("TO_LET") ||
  /(to-?let|rent)/i.test((p.purpose || "").replace(/[\s_]/g, "-") || "");
const LIVE_STAY_STATUS = ["PUBLISHED", "Active", "Published"];

export function HomeScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavigation<any>();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [stays, setStays] = useState<Stay[]>([]);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("all");

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await PropertyApi.list({ limit: 40, sort: "newest", purpose: "to-let" });
      const props = (res.properties || []).filter(isToLet);
      setProperties(props);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load listings");
    }
    try {
      const raw = await StayApi.list();
      const list = Array.isArray(raw) ? raw : ((raw as unknown as { stays?: Stay[] }).stays || []);
      setStays((list || []).filter(s => !s.status || LIVE_STAY_STATUS.includes(s.status)));
    } catch {
      setStays([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const goExplore = (params?: Record<string, string>) =>
    nav.navigate("Main" as never, { screen: "Explore", params } as never);
  const openProperty = (p: Property) =>
    nav.navigate("PropertyDetail", { id: String(p._id ?? p.id) } as never);
  const openStay = (s: Stay) => nav.navigate("StayDetail", { id: String(s._id) } as never);

  const toggleMode = (next: Mode) => {
    if (next === "all") {
      setMode("all");
      return;
    }
    setMode(m => (m === next ? "all" : next));
  };

  const cityStays = useMemo(
    () =>
      stays.filter(
        s =>
          !selectedCity ||
          [s.city, s.location].some(v => String(v || "").toLowerCase().includes(selectedCity.toLowerCase()))
      ),
    [stays, selectedCity]
  );
  const cityProperties = useMemo(
    () =>
      properties.filter(
        p =>
          !selectedCity ||
          [p.city, p.locality, p.location].some(v =>
            String(v || "").toLowerCase().includes(selectedCity.toLowerCase())
          )
      ),
    [properties, selectedCity]
  );
  const trendingStays = useMemo(() => cityStays.slice(0, 8), [cityStays]);

  type Offer = { key: string; kind: "stay"; data: Stay } | { key: string; kind: "property"; data: Property };

  const listOffers = useMemo<Offer[]>(() => {
    if (mode === "all") {
      return [
        ...cityStays.map(s => ({ key: `s-${String(s._id)}`, kind: "stay" as const, data: s })),
        ...cityProperties.map(p => ({ key: `p-${String(p._id ?? p.id)}`, kind: "property" as const, data: p })),
      ];
    }
    const s = mode === "stays" ? cityStays : [];
    const p = mode === "tolet" ? cityProperties : [];
    return [
      ...s.map(x => ({ key: `s-${String(x._id)}`, kind: "stay" as const, data: x })),
      ...p.map(x => ({ key: `p-${String(x._id ?? x.id)}`, kind: "property" as const, data: x })),
    ];
  }, [mode, cityStays, cityProperties]);

  const listTitle = LIST_TITLES[mode];

  const gridRows = useMemo(() => {
    const rows: Offer[][] = [];
    for (let i = 0; i < listOffers.length; i += 2) {
      rows.push(listOffers.slice(i, i + 2));
    }
    return rows;
  }, [listOffers]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Fixed Header with clean Status Bar breathing room */}
      <View
        style={[
          styles.header,
          {
            paddingTop: topInset(insets.top, 10),
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.brand, { color: colors.text }]} numberOfLines={1} allowFontScaling={false}>
            King of <Text style={{ color: colors.primary }}>Properties</Text>
          </Text>
        </View>

        <Pressable
          onPress={() => nav.navigate("Notifications")}
          style={[
            styles.iconBtn,
            { backgroundColor: colors.background, borderColor: colors.border },
          ]}
          accessibilityLabel="Notifications"
          hitSlop={6}
        >
          <Ionicons name="notifications-outline" size={19} color={colors.text} />
        </Pressable>

        <Pressable
          onPress={() => nav.navigate("Wishlist")}
          style={[
            styles.iconBtn,
            { backgroundColor: colors.background, borderColor: colors.border },
          ]}
          accessibilityLabel="Wishlist"
          hitSlop={6}
        >
          <Ionicons name="heart-outline" size={19} color={colors.primary} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Explore Cities */}
        <View style={styles.section}>
          <SectionHeader
            title="Explore Cities"
            actionLabel="View all"
            onAction={() => goExplore({})}
            style={{ paddingHorizontal: 16 }}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cityRail}
          >
            <Pressable
              onPress={() => setSelectedCity(null)}
              style={styles.cityItem}
              accessibilityRole="button"
              accessibilityLabel="Explore nearby cities"
            >
              <View
                style={[
                  styles.cityCircle,
                  {
                    backgroundColor: isDark ? "rgba(251,91,126,0.16)" : "#FFF1F2",
                    borderColor: selectedCity === null ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="location"
                  size={22}
                  color={selectedCity === null ? colors.primary : colors.textMuted}
                />
              </View>
              <Text
                numberOfLines={1}
                allowFontScaling={false}
                style={[
                  styles.cityLabel,
                  { color: selectedCity === null ? colors.primary : colors.text },
                ]}
              >
                Nearby
              </Text>
            </Pressable>

            {CITIES.map(city => {
              const isSelected = selectedCity === city.name;
              return (
                <Pressable
                  key={city.name}
                  onPress={() => setSelectedCity(city.name)}
                  style={styles.cityItem}
                  accessibilityRole="button"
                  accessibilityLabel={`Explore properties in ${city.name}`}
                >
                  <View
                    style={[
                      styles.cityCircle,
                      {
                        backgroundColor: colors.surfaceAlt,
                        borderColor: isSelected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <SmartImage uri={city.image} label={city.name} style={styles.cityImage} />
                  </View>
                  <Text
                    numberOfLines={1}
                    allowFontScaling={false}
                    style={[styles.cityLabel, { color: isSelected ? colors.primary : colors.text }]}
                  >
                    {city.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Active city filter indicator — tapping a city stays on Home */}
        {selectedCity ? (
          <View style={{ paddingHorizontal: 16 }}>
            <Pressable
              onPress={() => setSelectedCity(null)}
              style={[
                styles.cityActiveChip,
                { backgroundColor: colors.primary },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Clear ${selectedCity} filter`}
            >
              <Ionicons name="location" size={14} color="#fff" />
              <Text style={styles.cityActiveText}>Showing {selectedCity} listings</Text>
              <Ionicons name="close" size={15} color="#fff" />
            </Pressable>
          </View>
        ) : null}

        {/* Single Unified Category Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {CATEGORIES.map(c => {
            const active = mode === c.key;
            return (
              <Pressable
                key={c.key}
                onPress={() => toggleMode(c.key)}
                style={[
                  styles.catPill,
                  active
                    ? { backgroundColor: colors.primary, borderColor: colors.primary }
                    : { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Ionicons
                  name={c.icon as never}
                  size={15}
                  color={active ? colors.onPrimary : colors.primary}
                />
                <Text
                  style={[styles.catText, { color: active ? colors.onPrimary : colors.text }]}
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  {c.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Curated Horizontal Rail 1 — Trending Hotels & Villas (only in "all" view) */}
        {mode === "all" && !loading && trendingStays.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title={`${selectedCity ? `${selectedCity} ` : ""}Trending Hotels & Villas`}
              subtitle="Rest for a few hours, book by the hour"
              actionLabel="See all"
              onAction={() => toggleMode("stays")}
              style={{ paddingHorizontal: 16 }}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalRail}
            >
              {trendingStays.map(s => (
                <StayCard key={String(s._id)} stay={s} horizontal onPress={() => openStay(s)} />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Curated Horizontal Rail 2 — Top Rental Homes / Apartments & PG (only in "all" view) */}
        {mode === "all" && !loading && cityProperties.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title={`${selectedCity ? `${selectedCity} ` : ""}Top Apartments, PG & Rental Homes`}
              subtitle="Verified homes & apartments on rent"
              actionLabel="See all"
              onAction={() => toggleMode("tolet")}
              style={{ paddingHorizontal: 16 }}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalRail}
            >
              {cityProperties.slice(0, 8).map(p => (
                <PropertyCard
                  key={String(p._id ?? p.id)}
                  property={p}
                  horizontal
                  onPress={() => openProperty(p)}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Main 2-Column Feed */}
        <View style={[styles.section, { paddingHorizontal: 16 }]}>
          <SectionHeader
            title={selectedCity ? `${listTitle.title} in ${selectedCity}` : listTitle.title}
            subtitle={listTitle.subtitle}
            actionLabel={mode !== "all" ? "Reset" : undefined}
            onAction={mode !== "all" ? () => setMode("all") : undefined}
          />

          {loading ? (
            <View style={styles.gridRow}>
              <View style={styles.gridCell}>
                <PropertyCardSkeleton />
              </View>
              <View style={styles.gridCell}>
                <PropertyCardSkeleton />
              </View>
            </View>
          ) : error ? (
            <View style={[styles.errBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="cloud-offline-outline" size={28} color={colors.textMuted} />
              <Text style={[styles.errTitle, { color: colors.text }]}>{error}</Text>
              <Text style={[styles.errSub, { color: colors.textMuted }]}>
                Check your connection, then pull down to refresh.
              </Text>
            </View>
          ) : gridRows.length > 0 ? (
            gridRows.map((row, rowIdx) => (
              <View key={rowIdx} style={styles.gridRow}>
                {row.map(offer => (
                  <View key={offer.key} style={styles.gridCell}>
                    {offer.kind === "stay" ? (
                      <StayCard stay={offer.data} onPress={() => openStay(offer.data)} />
                    ) : (
                      <PropertyCard property={offer.data} onPress={() => openProperty(offer.data)} />
                    )}
                  </View>
                ))}
                {row.length === 1 ? <View style={styles.gridCell} /> : null}
              </View>
            ))
          ) : (
            <View style={[styles.errBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="search-outline" size={26} color={colors.textMuted} />
              <Text style={[styles.errTitle, { color: colors.text }]}>
                {selectedCity ? `No listings in ${selectedCity}` : "No listings found"}
              </Text>
              <Text style={[styles.errSub, { color: colors.textMuted }]}>
                {selectedCity
                  ? "Try another city or show listings from all cities."
                  : mode === "stays"
                    ? "Partner hotels and villas appear here as vendors add them."
                    : "Try a different category or pull to refresh."}
              </Text>
              {selectedCity ? (
                <Pressable onPress={() => setSelectedCity(null)} style={{ marginTop: 10 }}>
                  <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 13 }}>
                    Show all cities
                  </Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: {
    fontSize: 18,
    fontFamily: fonts.bold,
    fontWeight: "900",
    letterSpacing: -0.3,
    includeFontPadding: false,
  },
  scrollContent: {
    paddingTop: 14,
    paddingBottom: 28,
    gap: 18,
  },
  cityActiveChip: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  cityActiveText: { color: "#fff", fontSize: 12.5, fontWeight: "800" },
  section: {
    gap: 2,
  },
  cityRail: {
    paddingHorizontal: 16,
    gap: 14,
    paddingVertical: 2,
  },
  cityItem: {
    alignItems: "center",
    width: 64,
  },
  cityCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  cityImage: { width: "100%", height: "100%" },
  cityLabel: {
    fontSize: 11.5,
    fontFamily: fonts.medium,
    fontWeight: "700",
    marginTop: 6,
    textAlign: "center",
    includeFontPadding: false,
  },
  filterRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  catPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  catText: {
    fontSize: 12.5,
    fontFamily: fonts.medium,
    fontWeight: "700",
    includeFontPadding: false,
  },
  horizontalRail: {
    paddingHorizontal: 16,
    paddingBottom: 2,
  },
  gridRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 10,
  },
  gridCell: {
    flex: 1,
    minWidth: 0,
  },
  errBox: {
    alignItems: "center",
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
  },
  errTitle: {
    fontFamily: fonts.medium,
    fontWeight: "700",
    marginTop: 8,
    fontSize: 14,
    includeFontPadding: false,
  },
  errSub: {
    marginTop: 4,
    fontSize: 12.5,
    fontFamily: fonts.regular,
    textAlign: "center",
    includeFontPadding: false,
  },
});
