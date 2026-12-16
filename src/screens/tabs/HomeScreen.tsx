import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { fonts, topInset, useTheme } from "../../theme/ThemeProvider";
import { useAuth } from "../../auth/AuthProvider";
import { PropertyApi, StayApi } from "../../lib/api";
import type { Property, Stay } from "../../lib/types";
import { PropertyCard } from "../../components/PropertyCard";
import { StayCard } from "../../components/StayCard";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { SmartImage } from "../../components/ui/SmartImage";
import { PropertyCardSkeleton } from "../../components/ui/Skeleton";
import { initialsOf } from "../../utils/format";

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

type Mode = "all" | "tolet" | "hourly" | "villas" | "hotels";

const CATEGORIES: { key: Mode; label: string; icon: string }[] = [
  { key: "all", label: "All", icon: "grid-outline" },
  { key: "tolet", label: "To-Let Homes", icon: "home-outline" },
  { key: "hourly", label: "Hourly Stays", icon: "time-outline" },
  { key: "villas", label: "Villas", icon: "sunny-outline" },
  { key: "hotels", label: "Hotels", icon: "bed-outline" },
];

const LIST_TITLES: Record<Mode, { title: string; subtitle: string }> = {
  all: { title: "Explore All Listings", subtitle: "Verified rental homes, hotels & private villas" },
  hourly: { title: "Hourly Hotels & Villas", subtitle: "Book flexibly by the hour" },
  tolet: { title: "To-Let Rental Homes", subtitle: "Zero-brokerage homes & apartments" },
  villas: { title: "Private Villas", subtitle: "Curated villas for hourly relaxation" },
  hotels: { title: "Partner Hotels", subtitle: "Comfortable rooms, bookable by the hour" },
};

const isToLet = (p: Property) =>
  (p.listingType || "").toUpperCase().includes("TO_LET") ||
  /(to-?let|rent)/i.test((p.purpose || "").replace(/[\s_]/g, "-") || "");
const isVillaStay = (s: Stay) => /villa/i.test(`${s.type || ""} ${s.category || ""}`);
const LIVE_STAY_STATUS = ["PUBLISHED", "Active", "Published"];

export function HomeScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavigation<any>();
  const { user, guestMode } = useAuth();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [stays, setStays] = useState<Stay[]>([]);
  const [aiPrompt, setAiPrompt] = useState("");
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("all");
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.profileImage]);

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

  const greeting = (() => {
    const h = new Date().getHours();
    const g = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
    if (!user || guestMode) return `${g}, Guest`;
    return user.fullName ? `${g}, ${user.firstName || user.fullName.split(" ")[0]}` : g;
  })();

  const goExplore = (params?: Record<string, string>) =>
    nav.navigate("Main" as never, { screen: "Explore", params } as never);

  const goStays = () => nav.navigate("Main" as never, { screen: "Stays" } as never);
  const openProperty = (p: Property) =>
    nav.navigate("PropertyDetail", { id: String(p._id ?? p.id) } as never);
  const openStay = (s: Stay) => nav.navigate("StayDetail", { id: String(s._id) } as never);

  const askAi = () => {
    const q = aiPrompt.trim();
    if (!q) {
      nav.navigate("AiChat");
      return;
    }
    nav.navigate("AiChat", { seedMessage: q } as never);
  };

  const toggleMode = (next: Mode) => {
    if (next === "all") {
      setMode("all");
      return;
    }
    setMode(m => (m === next ? "all" : next));
  };

  const trendingStays = useMemo(() => stays.slice(0, 8), [stays]);

  type Offer = { key: string; kind: "stay"; data: Stay } | { key: string; kind: "property"; data: Property };

  const listOffers = useMemo<Offer[]>(() => {
    if (mode === "all") {
      return [
        ...stays.map(s => ({ key: `s-${String(s._id)}`, kind: "stay" as const, data: s })),
        ...properties.map(p => ({ key: `p-${String(p._id ?? p.id)}`, kind: "property" as const, data: p })),
      ];
    }
    const s =
      mode === "hourly"
        ? stays
        : mode === "hotels"
          ? stays.filter(s2 => /hotel/i.test(`${s2.type || ""} ${s2.category || ""}`))
          : mode === "villas"
            ? stays.filter(isVillaStay)
            : [];
    const p = mode === "tolet" ? properties : [];
    return [
      ...s.map(x => ({ key: `s-${String(x._id)}`, kind: "stay" as const, data: x })),
      ...p.map(x => ({ key: `p-${String(x._id ?? x.id)}`, kind: "property" as const, data: x })),
    ];
  }, [mode, stays, properties]);

  const listTitle = LIST_TITLES[mode];
  const avatarPhoto = !guestMode && user?.profileImage && !avatarFailed ? user.profileImage : null;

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
        <Pressable
          onPress={() => nav.navigate("Profile")}
          style={[
            styles.avatar,
            { backgroundColor: colors.secondary, borderColor: colors.border },
          ]}
          accessibilityLabel="Open profile"
        >
          {avatarPhoto ? (
            <Image
              source={{ uri: avatarPhoto }}
              style={styles.avatarImg}
              resizeMode="cover"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <Text style={[styles.avatarText, { color: colors.onPrimary }]} allowFontScaling={false}>
              {initialsOf(user?.fullName)}
            </Text>
          )}
        </Pressable>

        <View style={{ flex: 1 }}>
          <Text style={[styles.greet, { color: colors.textMuted }]} numberOfLines={1} allowFontScaling={false}>
            {greeting}
          </Text>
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
        {/* Search & AI Bar */}
        <View style={[styles.searchWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="search-outline" size={19} color={colors.textMuted} />
          <TextInput
            value={aiPrompt}
            onChangeText={setAiPrompt}
            placeholder='Search city, 2 BHK, or ask AI…'
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
            returnKeyType="search"
            onSubmitEditing={askAi}
          />
          <Pressable
            onPress={askAi}
            style={[styles.askBtn, { backgroundColor: colors.primary }]}
            accessibilityLabel="Ask AI assistant"
          >
            <Ionicons name="sparkles" size={14} color={colors.onPrimary} />
            <Text style={[styles.askBtnText, { color: colors.onPrimary }]} allowFontScaling={false}>
              Ask AI
            </Text>
          </Pressable>
        </View>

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
              onPress={() => {
                setSelectedCity(null);
                goExplore({});
              }}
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
                  onPress={() => {
                    setSelectedCity(city.name);
                    goExplore({ city: city.name });
                  }}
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
              title="Trending Hotels & Villas"
              subtitle="Rest for a few hours, book by the hour"
              actionLabel="See all"
              onAction={goStays}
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

        {/* Curated Horizontal Rail 2 — Top Rental Homes (only in "all" view) */}
        {mode === "all" && !loading && properties.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title="Top Rental Homes"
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
              {properties.slice(0, 8).map(p => (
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
            title={listTitle.title}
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
              <Text style={[styles.errTitle, { color: colors.text }]}>No listings found</Text>
              <Text style={[styles.errSub, { color: colors.textMuted }]}>
                {mode === "hotels" || mode === "hourly"
                  ? "Partner hotels appear here as vendors add them."
                  : "Try a different category or pull to refresh."}
              </Text>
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
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImg: { width: "100%", height: "100%" },
  avatarText: { fontSize: 14, fontFamily: fonts.medium, fontWeight: "800", includeFontPadding: false },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  greet: {
    fontSize: 11.5,
    fontFamily: fonts.medium,
    fontWeight: "600",
    includeFontPadding: false,
  },
  brand: {
    fontSize: 18,
    fontFamily: fonts.bold,
    fontWeight: "900",
    letterSpacing: -0.3,
    marginTop: 1,
    includeFontPadding: false,
  },
  scrollContent: {
    paddingTop: 14,
    paddingBottom: 28,
    gap: 18,
  },
  searchWrap: {
    marginHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 14,
    paddingRight: 6,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    height: 50,
    shadowColor: "#0F172A",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: fonts.regular,
    paddingVertical: 8,
    includeFontPadding: false,
  },
  askBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 11,
    height: 36,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  askBtnText: {
    fontSize: 12,
    fontFamily: fonts.medium,
    fontWeight: "800",
    includeFontPadding: false,
  },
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
