import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "react-native-vector-icons/Ionicons";
import MaterialCommunityIcons from "react-native-vector-icons/MaterialCommunityIcons";
import { useNavigation, useRoute } from "@react-navigation/native";
import { fonts, useTheme } from "../../theme/ThemeProvider";
import { StyleApi } from "../../lib/api";
import type { StyleExpert } from "../../lib/types";
import { SmartImage } from "../../components/ui/SmartImage";
import { StateView } from "../../components/ui/StateView";
import { ModalSheet } from "../../components/ui/ModalSheet";
import {
  styleExpertKey,
  styleExpertLocation,
  styleExpertPhoto,
  styleExperienceShort,
  stylePriceLabel,
  styleSpecs,
} from "../../utils/format";
import { goBackSafe } from "../../utils/goBack";

/** Editorial hero palette — a luxury studio feel that anchors the Style tab. */
const HERO = {
  bg: "#1A1421",
  bgDark: "#121019",
  gold: "#E9C893",
  rose: "#E11D48",
  roseSoft: "#FB7185",
  onDark: "#FFFFFF",
  muted: "rgba(255,255,255,0.68)",
  glass: "rgba(255,255,255,0.11)",
  glassBorder: "rgba(255,255,255,0.16)",
};

/** Category cards mirror the web marketplace (src/app/style/page.tsx). */
const CATEGORIES = [
  {
    id: "furniture",
    line1: "Furniture",
    line2: "Experts",
    label: "Furniture Experts",
    subtitle: "Skilled craftsmen & woodworkers",
    hint: "Custom furniture, woodwork & fitting",
    icon: "bed-outline" as const,
    tint: "#FFF1F2",
    accent: "#E11D48",
  },
  {
    id: "interior-designers",
    line1: "Interior",
    line2: "Designers",
    label: "Interior Designers",
    subtitle: "Creative professionals for your space",
    hint: "Layouts, décor & complete styling",
    icon: "color-palette-outline" as const,
    tint: "#F5F3FF",
    accent: "#8B5CF6",
  },
  {
    id: "renovation",
    line1: "Renovation",
    line2: "Experts",
    label: "Renovation Experts",
    subtitle: "Trusted professionals for your space",
    hint: "Remodelling, repairs & execution",
    icon: "hammer-outline" as const,
    tint: "#F0F9FF",
    accent: "#0284C7",
  },
];

type Opt = { value: string; label: string };
const CITY_OPTS: Opt[] = [
  { value: "All", label: "All Locations" },
  { value: "Udaipur", label: "Udaipur, Rajasthan" },
  { value: "Jaipur", label: "Jaipur, Rajasthan" },
  { value: "Jodhpur", label: "Jodhpur, Rajasthan" },
  { value: "Mumbai", label: "Mumbai, Maharashtra" },
  { value: "Delhi", label: "Delhi / NCR" },
];
const RATING_OPTS: Opt[] = [
  { value: "All", label: "All Ratings" },
  { value: "4.5", label: "4.5+ ★" },
  { value: "4.0", label: "4.0+ ★" },
];
const EXPERIENCE_OPTS: Opt[] = [
  { value: "All", label: "All Experience" },
  { value: "5", label: "5+ Years" },
  { value: "10", label: "10+ Years" },
];
const SORT_OPTS: Opt[] = [
  { value: "relevance", label: "Recommended" },
  { value: "rating", label: "Rating: High to Low" },
  { value: "experience", label: "Experience: High to Low" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
];

const SORT_SHORT: Record<string, string> = {
  relevance: "Sort",
  rating: "Top rated",
  experience: "Most exp.",
  price_asc: "Price ↑",
  price_desc: "Price ↓",
};

type PickTarget = "location" | "rating" | "experience" | "sort" | "filters" | null;

function TrustPill({ icon, text }: { icon: string; text: string }) {
  return (
    <View style={styles.trustPill}>
      <Ionicons name={icon as never} size={11} color={HERO.gold} />
      <Text style={styles.trustTxt} allowFontScaling={false}>
        {text}
      </Text>
    </View>
  );
}

function FilterChip({
  icon,
  iconColor,
  label,
  active,
  onPress,
}: {
  icon: string;
  iconColor: string;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const { colors, isDark } = useTheme();
  const activeBg = isDark ? "rgba(251,91,126,0.16)" : "#FFF1F2";
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? activeBg : colors.surface,
          borderColor: active ? colors.primary : colors.border,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Filter by ${label}`}
      accessibilityState={{ selected: active }}
    >
      <Ionicons name={icon as never} size={11} color={active ? colors.primary : iconColor} />
      <Text
        numberOfLines={1}
        allowFontScaling={false}
        style={[styles.chipTxt, { color: active ? colors.primary : colors.text }]}
      >
        {label}
      </Text>
      <Ionicons name="chevron-down" size={9} color={active ? colors.primary : colors.textMuted} />
    </Pressable>
  );
}

function OptRow({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors, isDark } = useTheme();
  const activeBg = isDark ? "rgba(251,91,126,0.14)" : "#FFF1F2";
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.optRow,
        {
          backgroundColor: selected ? activeBg : "transparent",
          borderBottomColor: colors.border,
        },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <Text
        numberOfLines={1}
        allowFontScaling={false}
        style={[styles.optTxt, { color: selected ? colors.primary : colors.text }]}
      >
        {label}
      </Text>
      <View
        style={[
          styles.optCheck,
          {
            backgroundColor: selected ? colors.primary : "transparent",
            borderColor: selected ? colors.primary : colors.border,
          },
        ]}
      >
        {selected ? <Ionicons name="checkmark" size={13} color={colors.onPrimary} /> : null}
      </View>
    </Pressable>
  );
}

function SheetTitle({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text style={[styles.sheetTitle, { color: colors.text }]} allowFontScaling={false}>
      {text}
    </Text>
  );
}

function SheetLabel({ text }: { text: string }) {
  const { colors, isDark } = useTheme();
  return (
    <Text
      style={[styles.sheetLabel, { color: isDark ? HERO.roseSoft : colors.primary }]}
      allowFontScaling={false}
    >
      {text}
    </Text>
  );
}

export function ExpertsScreen() {
  const { colors, isDark } = useTheme();
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const searchRef = useRef<React.ElementRef<typeof TextInput>>(null);
  // Opened as the "Style" footer tab (no back arrow) vs. pushed from Home.
  const isTab = route.params?.tab === true;
  const heroBg = isDark ? HERO.bgDark : HERO.bg;

  const [experts, setExperts] = useState<StyleExpert[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Marketplace filters — same query contract as the web page.
  const [category, setCategory] = useState(CATEGORIES[0].id);
  const [city, setCity] = useState("All");
  const [minRating, setMinRating] = useState("All");
  const [minExperience, setMinExperience] = useState("All");
  const [sort, setSort] = useState("relevance");
  const [searchText, setSearchText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [pick, setPick] = useState<PickTarget>(null);

  // Heart is a light local toggle (visual parity with the web card).
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const activeCat = CATEGORIES.find(c => c.id === category) || CATEGORIES[0];

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await StyleApi.listExperts({
        category,
        city,
        search: searchQuery,
        sort,
        minRating,
        minExperience,
      });
      setExperts(res.professionals || res.experts || []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load experts");
      setExperts([]);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // A fresh list is fetched whenever a filter changes (like the web page).
  useEffect(() => {
    setExperts([]);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, city, minRating, minExperience, sort, searchQuery]);

  const resetFilters = () => {
    setCategory(CATEGORIES[0].id);
    setCity("All");
    setMinRating("All");
    setMinExperience("All");
    setSort("relevance");
    setSearchText("");
    setSearchQuery("");
    setPick(null);
  };

  const filtersActive =
    category !== CATEGORIES[0].id ||
    city !== "All" ||
    minRating !== "All" ||
    minExperience !== "All" ||
    sort !== "relevance" ||
    !!searchQuery;

  const commitSearch = () => {
    Keyboard.dismiss();
    setSearchQuery(searchText.trim());
  };

  const clearSearch = () => {
    setSearchText("");
    setSearchQuery("");
    searchRef.current?.clear();
  };

  const toggleHeart = (key: string) =>
    setSavedIds(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const renderHeader = () => (
    <View>
      {/* Premium editorial hero */}
      <View style={[styles.hero, { backgroundColor: heroBg }]}>
        <View style={[styles.glow, styles.glowRoseOuter]} pointerEvents="none" />
        <View style={[styles.glow, styles.glowRoseMid]} pointerEvents="none" />
        <View style={[styles.glow, styles.glowRoseInner]} pointerEvents="none" />
        <View style={[styles.glow, styles.glowGoldOuter]} pointerEvents="none" />
        <View style={[styles.glow, styles.glowGoldInner]} pointerEvents="none" />
        <View style={styles.heroInner}>
          <View style={styles.eyebrow}>
            <Ionicons name="sparkles" size={10} color={HERO.gold} />
            <Text style={styles.eyebrowTxt} allowFontScaling={false}>
              KINGS STYLE STUDIO
            </Text>
          </View>
          <Text style={styles.heroTitle} allowFontScaling={false}>
            {"Every great space\nstarts with the "}
            <Text style={styles.heroAccent}>right expert.</Text>
          </Text>
          <Text style={styles.heroSub} allowFontScaling={false}>
            Verified furniture makers, interior designers & renovation pros — compare profiles and
            request a consultation in minutes.
          </Text>
          <View style={styles.trustRow}>
            <TrustPill icon="checkmark-circle" text="Verified pros" />
            <TrustPill icon="star" text="Real ratings" />
            <TrustPill icon="shield-checkmark-outline" text="Clear pricing" />
          </View>
        </View>
      </View>

      {/* Floating search bar — always visible so new users know what to do */}
      <View style={styles.searchWrap}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons name="search" size={17} color={colors.primary} />
          <TextInput
            ref={searchRef}
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={commitSearch}
            returnKeyType="search"
            autoCapitalize="none"
            placeholder="Search experts, styles or services..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {searchText ? (
            <Pressable onPress={clearSearch} hitSlop={8} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={17} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Category selector */}
      <View style={styles.sectionBlock}>
        <Text style={[styles.kicker, { color: colors.textMuted }]} allowFontScaling={false}>
          BROWSE BY SPECIALTY
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catRail}
        >
          {CATEGORIES.map(cat => {
            const active = cat.id === category;
            const activeBg = isDark ? "rgba(251,91,126,0.14)" : cat.tint;
            return (
              <Pressable
                key={cat.id}
                onPress={() => setCategory(cat.id)}
                style={[
                  styles.catCard,
                  {
                    backgroundColor: active ? activeBg : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                  active && styles.catCardActive,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <View style={styles.catTop}>
                  <View
                    style={[
                      styles.catIcon,
                      { backgroundColor: active ? cat.accent : isDark ? colors.surfaceAlt : cat.tint },
                    ]}
                  >
                    <Ionicons name={cat.icon} size={19} color={active ? "#FFFFFF" : cat.accent} />
                  </View>
                  {active ? (
                    <View style={[styles.catCheck, { backgroundColor: cat.accent }]}>
                      <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                    </View>
                  ) : null}
                </View>
                <Text
                  numberOfLines={2}
                  allowFontScaling={false}
                  style={[styles.catTitle, { color: active ? colors.primary : colors.text }]}
                >
                  {cat.line1} {cat.line2}
                </Text>
                <Text
                  numberOfLines={2}
                  allowFontScaling={false}
                  style={[styles.catHint, { color: colors.textMuted }]}
                >
                  {cat.hint}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* First-time user guidance */}
      <View
        style={[
          styles.helper,
          {
            backgroundColor: isDark ? "rgba(251,91,126,0.10)" : "#FFF4F6",
            borderColor: isDark ? "rgba(251,91,126,0.24)" : "#FAD4DC",
          },
        ]}
      >
        <Ionicons name="information-circle" size={16} color={colors.primary} />
        <Text style={[styles.helperTxt, { color: colors.text }]} allowFontScaling={false}>
          <Text style={{ fontWeight: "800" }}>How it works:</Text> choose a specialty above, compare
          verified profiles, then tap <Text style={{ fontWeight: "800" }}>View Profile</Text> to see
          work & send a request.
        </Text>
      </View>

      {/* Section heading + live expert count */}
      <View style={styles.sectionRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.sectionTitle, { color: colors.text }]} allowFontScaling={false}>
            {activeCat.label}
          </Text>
          <Text style={[styles.sectionSub, { color: colors.textMuted }]} allowFontScaling={false}>
            {activeCat.subtitle}
          </Text>
        </View>
        <View
          style={[
            styles.countPill,
            {
              backgroundColor: isDark ? "rgba(251,91,126,0.14)" : "#FFF1F2",
              borderColor: isDark ? "rgba(251,91,126,0.30)" : "#FAD4DC",
            },
          ]}
        >
          <Text style={[styles.countTxt, { color: colors.primary }]} allowFontScaling={false}>
            {experts.length} {experts.length === 1 ? "Expert" : "Experts"}
          </Text>
        </View>
      </View>

      {/* Filter bar with active values */}
      <View style={styles.filters}>
        <FilterChip
          icon="location"
          iconColor={colors.primary}
          label={city === "All" ? "Location" : city.split(",")[0]}
          active={city !== "All"}
          onPress={() => setPick("location")}
        />
        <FilterChip
          icon="star"
          iconColor="#F59E0B"
          label={minRating === "All" ? "Rating" : `${minRating}+ ★`}
          active={minRating !== "All"}
          onPress={() => setPick("rating")}
        />
        <FilterChip
          icon="briefcase-outline"
          iconColor={colors.textMuted}
          label={minExperience === "All" ? "Experience" : `${minExperience}+ yrs`}
          active={minExperience !== "All"}
          onPress={() => setPick("experience")}
        />
        <FilterChip
          icon="options"
          iconColor={colors.textMuted}
          label={SORT_SHORT[sort] || "Sort"}
          active={sort !== "relevance"}
          onPress={() => setPick("sort")}
        />
      </View>

      {filtersActive ? (
        <Pressable onPress={resetFilters} style={styles.clearRow} hitSlop={6}>
          <Ionicons name="refresh-outline" size={12} color={colors.primary} />
          <Text style={[styles.clearTxt, { color: colors.primary }]} allowFontScaling={false}>
            Reset all filters
          </Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView edges={["top"]} style={[styles.root, { backgroundColor: heroBg }]}>
      <StatusBar barStyle="light-content" />
      {/* Fixed premium top bar */}
      <View style={styles.topBar}>
        {!isTab ? (
          <Pressable
            onPress={() => goBackSafe(nav)}
            style={styles.backBtn}
            accessibilityLabel="Go back"
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={23} color={HERO.onDark} />
          </Pressable>
        ) : null}
        <View style={[styles.crownMark, { backgroundColor: HERO.rose }]}>
          <MaterialCommunityIcons name="crown" size={17} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.topTitle} allowFontScaling={false}>
            {isTab ? "Style" : "Design & Style Experts"}
          </Text>
          <Text style={styles.topSub} allowFontScaling={false}>
            {isTab ? "Curated experts for your space" : "Interior, architecture & styling pros"}
          </Text>
        </View>
        <View style={styles.headerBtns}>
          <Pressable
            onPress={() => searchRef.current?.focus()}
            style={styles.hbtn}
            accessibilityLabel="Search experts"
          >
            <Ionicons name="search" size={17} color={HERO.onDark} />
          </Pressable>
          <Pressable
            onPress={() => setPick("filters")}
            style={styles.hbtn}
            accessibilityLabel="All filter options"
          >
            <Ionicons name="options" size={17} color={HERO.onDark} />
            {filtersActive ? <View style={styles.filterDot} /> : null}
          </Pressable>
        </View>
      </View>

      <FlatList
        data={loading ? [] : experts}
        keyExtractor={(x, i) => styleExpertKey(x) || String(i)}
        ListHeaderComponent={renderHeader}
        style={[styles.list, { backgroundColor: colors.background }]}
        contentContainerStyle={[styles.listContent, { backgroundColor: colors.background }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load(true);
              setRefreshing(false);
            }}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyWrap}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.loadingTxt, { color: colors.textMuted }]} allowFontScaling={false}>
                Finding trusted experts...
              </Text>
            </View>
          ) : error ? (
            <StateView
              visible
              kind="error"
              title="Couldn't load experts"
              message={error}
              onRetry={() => void load()}
              style={{ borderRadius: 0, backgroundColor: colors.background }}
            />
          ) : (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.emptyIcon,
                  { backgroundColor: isDark ? "rgba(251,91,126,0.14)" : "#FFF1F2" },
                ]}
              >
                <Ionicons name="search-outline" size={28} color={colors.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.text }]} allowFontScaling={false}>
                No experts found here yet
              </Text>
              <Text style={[styles.emptyMsg, { color: colors.textMuted }]} allowFontScaling={false}>
                Try another specialty, widen your location, or clear filters to see all available
                verified experts.
              </Text>
              {filtersActive ? (
                <Pressable
                  onPress={resetFilters}
                  style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.emptyBtnTxt} allowFontScaling={false}>
                    Clear all filters
                  </Text>
                </Pressable>
              ) : null}
            </View>
          )
        }
        renderItem={({ item }) => {
          const key = styleExpertKey(item);
          const saved = savedIds.has(key);
          const expLabel = styleExperienceShort(item);
          const price = stylePriceLabel(item);
          const specs = styleSpecs(item);
          const ratingLabel =
            typeof item.rating === "number" && !Number.isNaN(item.rating)
              ? item.rating.toFixed(1)
              : "—";
          return (
            <Pressable
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={() => nav.navigate("ExpertDetail", { id: key })}
              accessibilityRole="button"
            >
              <View style={styles.cardTop}>
                <View style={styles.avatarWrap}>
                  <SmartImage uri={styleExpertPhoto(item)} label="Expert" style={styles.cardImg} />
                  {item.isVerified !== false ? (
                    <View style={styles.verBadge}>
                      <Ionicons name="checkmark-circle" size={13} color="#10B981" />
                      <Text style={styles.verTxt} allowFontScaling={false}>
                        Verified
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.cardInfo}>
                  <Text
                    numberOfLines={2}
                    allowFontScaling={false}
                    style={[styles.cardName, { color: colors.text }]}
                  >
                    {item.name}
                  </Text>
                  {item.title || item.specialization ? (
                    <Text
                      numberOfLines={1}
                      allowFontScaling={false}
                      style={[styles.cardTitle, { color: colors.textMuted }]}
                    >
                      {item.title || item.specialization}
                    </Text>
                  ) : null}

                  <View style={styles.metaRow}>
                    <Ionicons name="location" size={12} color={colors.primary} />
                    <Text
                      numberOfLines={1}
                      allowFontScaling={false}
                      style={[styles.metaTxt, { color: colors.textMuted }]}
                    >
                      {styleExpertLocation(item)}
                    </Text>
                  </View>

                  <View style={styles.badgeRow}>
                    {expLabel ? (
                      <View style={[styles.miniBadge, { backgroundColor: colors.chipBg }]}>
                        <Ionicons name="briefcase-outline" size={11} color={colors.textMuted} />
                        <Text
                          style={[styles.miniBadgeTxt, { color: colors.text }]}
                          allowFontScaling={false}
                        >
                          {expLabel}
                        </Text>
                      </View>
                    ) : null}
                    <View style={styles.ratingBadge}>
                      <Ionicons name="star" size={11} color="#F59E0B" />
                      <Text style={styles.rateNum} allowFontScaling={false}>
                        {ratingLabel}
                      </Text>
                      <Text style={[styles.rateCnt, { color: colors.textMuted }]} allowFontScaling={false}>
                        ({item.reviewCount ?? 0})
                      </Text>
                    </View>
                  </View>
                </View>

                <Pressable
                  style={styles.heart}
                  hitSlop={10}
                  onPress={() => toggleHeart(key)}
                  accessibilityLabel="Save expert"
                >
                  <Ionicons
                    name={saved ? "heart" : "heart-outline"}
                    size={18}
                    color={saved ? colors.primary : colors.textMuted}
                  />
                </Pressable>
              </View>

              {price ? (
                <View
                  style={[
                    styles.priceStrip,
                    {
                      backgroundColor: isDark ? "rgba(251,91,126,0.10)" : "#FFF5F6",
                      borderColor: isDark ? "rgba(251,91,126,0.20)" : "#FBE1E6",
                    },
                  ]}
                >
                  <Text style={[styles.priceCaption, { color: colors.textMuted }]} allowFontScaling={false}>
                    STARTING FROM
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.price, { color: colors.primary }]}
                    allowFontScaling={false}
                  >
                    {price}
                  </Text>
                </View>
              ) : null}

              <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
                <View style={styles.tagList}>
                  {specs.slice(0, 2).map((s, i) => (
                    <Text
                      key={i}
                      numberOfLines={1}
                      allowFontScaling={false}
                      style={[
                        styles.tag,
                        { backgroundColor: colors.chipBg, color: colors.text, borderColor: colors.border },
                      ]}
                    >
                      {s}
                    </Text>
                  ))}
                </View>
                <View style={[styles.viewBtn, { backgroundColor: colors.primary }]}>
                  <Text style={styles.viewTxt} allowFontScaling={false}>
                    View Profile
                  </Text>
                  <Ionicons name="arrow-forward" size={12} color="#FFFFFF" />
                </View>
              </View>
            </Pressable>
          );
        }}
      />

      {/* Filter pickers (single or all-in-one, like the web drawer) */}
      <ModalSheet
        visible={pick !== null}
        onClose={() => setPick(null)}
        height={pick === "filters" ? "74%" : "46%"}
      >
        <View>
          <SheetTitle
            text={
              pick === "location"
                ? "Choose Location"
                : pick === "rating"
                  ? "Minimum Rating"
                  : pick === "experience"
                    ? "Minimum Experience"
                    : pick === "sort"
                      ? "Sort Experts"
                      : `Filter ${activeCat.label}`
            }
          />
          <Text style={[styles.sheetSub, { color: colors.textMuted }]} allowFontScaling={false}>
            Refine the list to find the right fit for your project.
          </Text>

          {(pick === "location" || pick === "filters") && (
            <View>
              <SheetLabel text="CITY / LOCATION" />
              {CITY_OPTS.map(o => (
                <OptRow
                  key={o.value}
                  label={o.label}
                  selected={city === o.value}
                  onPress={() => {
                    setCity(o.value);
                    if (pick !== "filters") setPick(null);
                  }}
                />
              ))}
            </View>
          )}

          {(pick === "rating" || pick === "filters") && (
            <View>
              <SheetLabel text="MIN RATING" />
              {RATING_OPTS.map(o => (
                <OptRow
                  key={o.value}
                  label={o.label}
                  selected={minRating === o.value}
                  onPress={() => {
                    setMinRating(o.value);
                    if (pick !== "filters") setPick(null);
                  }}
                />
              ))}
            </View>
          )}

          {(pick === "experience" || pick === "filters") && (
            <View>
              <SheetLabel text="MIN EXPERIENCE" />
              {EXPERIENCE_OPTS.map(o => (
                <OptRow
                  key={o.value}
                  label={o.label}
                  selected={minExperience === o.value}
                  onPress={() => {
                    setMinExperience(o.value);
                    if (pick !== "filters") setPick(null);
                  }}
                />
              ))}
            </View>
          )}

          {(pick === "sort" || pick === "filters") && (
            <View>
              <SheetLabel text="SORT BY" />
              {SORT_OPTS.map(o => (
                <OptRow
                  key={o.value}
                  label={o.label}
                  selected={sort === o.value}
                  onPress={() => {
                    setSort(o.value);
                    if (pick !== "filters") setPick(null);
                  }}
                />
              ))}
            </View>
          )}

          {pick === "filters" ? (
            <View style={styles.sheetActions}>
              <Pressable
                onPress={resetFilters}
                style={[styles.sheetBtn, { backgroundColor: colors.surfaceAlt }]}
              >
                <Text style={[styles.sheetBtnTxt, { color: colors.text }]} allowFontScaling={false}>
                  Clear All
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPick(null)}
                style={[styles.sheetBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.sheetBtnTxt, { color: colors.onPrimary }]} allowFontScaling={false}>
                  Show Results
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </ModalSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
  },
  backBtn: { width: 32, height: 36, justifyContent: "center", alignItems: "center" },
  crownMark: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  topTitle: {
    color: HERO.onDark,
    fontSize: 19,
    fontFamily: fonts.bold,
    fontWeight: "800",
    letterSpacing: -0.3,
    includeFontPadding: false,
  },
  topSub: {
    color: HERO.muted,
    fontSize: 11,
    fontFamily: fonts.regular,
    marginTop: 1,
    includeFontPadding: false,
  },
  headerBtns: { flexDirection: "row", gap: 8 },
  hbtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: HERO.glass,
    borderWidth: 1,
    borderColor: HERO.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  filterDot: {
    position: "absolute",
    top: 3,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: HERO.roseSoft,
    borderWidth: 1.5,
    borderColor: HERO.bg,
  },

  list: { flex: 1 },
  listContent: {
    paddingBottom: 28,
    flexGrow: 1,
  },
  emptyWrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 32, gap: 10 },
  loadingTxt: { fontSize: 12.5, fontFamily: fonts.medium },

  /* Hero */
  hero: {
    paddingTop: 14,
    paddingBottom: 34,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: "hidden",
  },
  glow: { position: "absolute", borderRadius: 999 },
  // Layered translucent circles create a soft radial glow without a gradient dependency.
  glowRoseOuter: {
    width: 320,
    height: 320,
    top: -170,
    right: -135,
    backgroundColor: "rgba(225,29,72,0.07)",
  },
  glowRoseMid: {
    width: 240,
    height: 240,
    top: -130,
    right: -95,
    backgroundColor: "rgba(225,29,72,0.08)",
  },
  glowRoseInner: {
    width: 160,
    height: 160,
    top: -95,
    right: -60,
    backgroundColor: "rgba(225,29,72,0.10)",
  },
  glowGoldOuter: {
    width: 220,
    height: 220,
    bottom: -150,
    left: -90,
    backgroundColor: "rgba(233,200,147,0.05)",
  },
  glowGoldInner: {
    width: 140,
    height: 140,
    bottom: -105,
    left: -55,
    backgroundColor: "rgba(233,200,147,0.06)",
  },
  heroInner: { paddingHorizontal: 16 },
  eyebrow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(233,200,147,0.35)",
    backgroundColor: "rgba(233,200,147,0.12)",
  },
  eyebrowTxt: {
    color: HERO.gold,
    fontSize: 9.5,
    fontFamily: fonts.bold,
    fontWeight: "800",
    letterSpacing: 1.1,
    includeFontPadding: false,
  },
  heroTitle: {
    color: HERO.onDark,
    fontSize: 23,
    fontFamily: fonts.bold,
    fontWeight: "800",
    lineHeight: 30,
    letterSpacing: -0.5,
    marginTop: 12,
    includeFontPadding: false,
  },
  heroAccent: { color: HERO.gold },
  heroSub: {
    color: HERO.muted,
    fontSize: 12,
    fontFamily: fonts.regular,
    lineHeight: 18,
    marginTop: 8,
    includeFontPadding: false,
  },
  trustRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 14 },
  trustPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: HERO.glass,
    borderWidth: 1,
    borderColor: HERO.glassBorder,
  },
  trustTxt: {
    color: HERO.onDark,
    fontSize: 10,
    fontFamily: fonts.medium,
    fontWeight: "600",
    includeFontPadding: false,
  },

  /* Search */
  searchWrap: {
    marginHorizontal: 16,
    marginTop: -19,
    zIndex: 2,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 15,
    borderWidth: 1,
    shadowColor: "#0F172A",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: fonts.regular,
    fontWeight: "500",
    paddingVertical: 0,
  },

  /* Categories */
  sectionBlock: { marginTop: 18 },
  kicker: {
    fontSize: 10,
    fontFamily: fonts.bold,
    fontWeight: "800",
    letterSpacing: 1,
    marginHorizontal: 16,
    marginBottom: 9,
    includeFontPadding: false,
  },
  catRail: { paddingHorizontal: 16, gap: 10, paddingBottom: 2 },
  catCard: {
    width: 158,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  catCardActive: {
    shadowColor: "#E11D48",
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  catTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  catIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  catCheck: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  catTitle: {
    fontSize: 13.5,
    fontFamily: fonts.bold,
    fontWeight: "800",
    lineHeight: 17,
    includeFontPadding: false,
  },
  catHint: {
    fontSize: 10.5,
    fontFamily: fonts.regular,
    lineHeight: 15,
    marginTop: 3,
    includeFontPadding: false,
  },

  /* Guidance */
  helper: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 13,
    borderWidth: 1,
  },
  helperTxt: {
    flex: 1,
    fontSize: 11,
    fontFamily: fonts.regular,
    lineHeight: 16,
    includeFontPadding: false,
  },

  /* Section + filters */
  sectionRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 11,
  },
  sectionTitle: {
    fontSize: 17,
    fontFamily: fonts.bold,
    fontWeight: "800",
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  sectionSub: {
    fontSize: 11.5,
    fontFamily: fonts.regular,
    marginTop: 2,
    includeFontPadding: false,
  },
  countPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 1,
  },
  countTxt: { fontSize: 10.5, fontFamily: fonts.bold, fontWeight: "800", includeFontPadding: false },

  filters: { flexDirection: "row", gap: 6, marginHorizontal: 16, marginBottom: 4 },
  chip: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    height: 34,
    paddingHorizontal: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipTxt: {
    fontSize: 10,
    fontFamily: fonts.medium,
    fontWeight: "700",
    includeFontPadding: false,
  },
  clearRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    marginHorizontal: 16,
    marginTop: 7,
  },
  clearTxt: { fontSize: 11, fontFamily: fonts.medium, fontWeight: "700" },

  /* Expert card */
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    marginTop: 10,
    padding: 13,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: "#0F172A",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  cardTop: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  avatarWrap: { width: 82, height: 86 },
  cardImg: { width: 82, height: 82, borderRadius: 15 },
  verBadge: {
    position: "absolute",
    bottom: 0,
    left: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#ECFDF5",
    borderRadius: 7,
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  verTxt: { color: "#047857", fontSize: 9, fontFamily: fonts.bold, fontWeight: "800" },
  cardInfo: { flex: 1, minWidth: 0, paddingRight: 18 },
  cardName: {
    fontSize: 14.5,
    fontFamily: fonts.bold,
    fontWeight: "800",
    lineHeight: 19,
    includeFontPadding: false,
  },
  cardTitle: {
    fontSize: 11.5,
    fontFamily: fonts.regular,
    fontWeight: "500",
    marginTop: 2,
    includeFontPadding: false,
  },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  metaTxt: { fontSize: 11, fontFamily: fonts.regular, fontWeight: "500", flexShrink: 1 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 7 },
  miniBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3.5,
    borderRadius: 7,
  },
  miniBadgeTxt: { fontSize: 10, fontFamily: fonts.medium, fontWeight: "700" },
  ratingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(245,158,11,0.12)",
    paddingHorizontal: 7,
    paddingVertical: 3.5,
    borderRadius: 7,
  },
  rateNum: {
    color: "#B45309",
    fontSize: 10.5,
    fontFamily: fonts.bold,
    fontWeight: "800",
  },
  rateCnt: { fontSize: 9.5, fontFamily: fonts.regular },
  heart: { position: "absolute", top: -2, right: -4, padding: 4, zIndex: 2 },

  priceStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  priceCaption: {
    fontSize: 9.5,
    fontFamily: fonts.bold,
    fontWeight: "800",
    letterSpacing: 0.8,
    includeFontPadding: false,
  },
  price: {
    fontSize: 13.5,
    fontFamily: fonts.bold,
    fontWeight: "800",
    flexShrink: 1,
    textAlign: "right",
    includeFontPadding: false,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 11,
    paddingTop: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tagList: { flexDirection: "row", gap: 5, flex: 1, minWidth: 0 },
  tag: {
    fontSize: 9.5,
    fontFamily: fonts.medium,
    fontWeight: "700",
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 7,
    overflow: "hidden",
    maxWidth: 92,
    borderWidth: StyleSheet.hairlineWidth,
  },
  viewBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  viewTxt: { color: "#FFFFFF", fontSize: 11.5, fontFamily: fonts.bold, fontWeight: "800" },

  /* Empty */
  emptyCard: {
    marginHorizontal: 16,
    marginTop: 14,
    padding: 26,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: fonts.bold,
    fontWeight: "800",
    textAlign: "center",
    includeFontPadding: false,
  },
  emptyMsg: {
    fontSize: 12.5,
    fontFamily: fonts.regular,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 6,
    maxWidth: 290,
  },
  emptyBtn: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 11,
  },
  emptyBtnTxt: { color: "#FFFFFF", fontSize: 12.5, fontFamily: fonts.bold, fontWeight: "800" },

  /* Sheet */
  sheetTitle: {
    fontSize: 18,
    fontFamily: fonts.bold,
    fontWeight: "800",
    marginBottom: 3,
    includeFontPadding: false,
  },
  sheetSub: { fontSize: 12, fontFamily: fonts.regular, marginBottom: 4 },
  sheetLabel: {
    fontSize: 10.5,
    fontFamily: fonts.bold,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginTop: 16,
    marginBottom: 6,
  },
  optRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 13,
    borderRadius: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optTxt: { fontSize: 13.5, fontFamily: fonts.medium, fontWeight: "700", flex: 1 },
  optCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetActions: { flexDirection: "row", gap: 10, marginTop: 22 },
  sheetBtn: { flex: 1, height: 46, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  sheetBtnTxt: { fontSize: 13, fontFamily: fonts.bold, fontWeight: "800" },
});
