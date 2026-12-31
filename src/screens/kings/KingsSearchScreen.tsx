import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { KingsApi } from "../../lib/api";
import { KINGS_CATEGORIES, compactCount } from "../../utils/kings";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { StateView } from "../../components/ui/StateView";
import type { KingsSearchSuggestions, KingsVideo } from "../../lib/types";
import { goBackSafe } from "../../utils/goBack";

const PAGE_SIZE = 18;

/** KINGS discovery: suggestions, filters (category / city / price) & result grid. */
export function KingsSearchScreen() {
  const { colors } = useTheme();
  const nav = useNavigation<any>();
  const route = useRoute<any>();

  const initialQ: string = route.params?.hashtag
    ? `#${route.params.hashtag}`
    : route.params?.q
      ? String(route.params.q)
      : "";

  const [q, setQ] = useState(initialQ);
  const [category, setCategory] = useState("");
  const [city, setCity] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [suggestions, setSuggestions] = useState<KingsSearchSuggestions | null>(null);
  const [results, setResults] = useState<KingsVideo[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  // Mirror of the filter inputs so one-shot actions (chip / suggestion taps)
  // can search with the value they just set instead of a stale render's state.
  const filtersRef = useRef({ q, category, city, minPrice, maxPrice });
  filtersRef.current = { q, category, city, minPrice, maxPrice };

  useEffect(() => {
    KingsApi.searchSuggestions()
      .then(setSuggestions)
      .catch(() => setSuggestions(null));
  }, []);

  const runSearch = useCallback(
    async (mode: "reset" | "more", override?: Partial<{ q: string; category: string; city: string; minPrice: string; maxPrice: string }>) => {
      if (busyRef.current) return;
      if (mode === "more" && (!hasMore || !cursor)) return;
      const f = { ...filtersRef.current, ...override };
      busyRef.current = true;
      if (mode === "reset") {
        setLoading(true);
        setError(null);
        setResults([]);
      } else {
        setLoadingMore(true);
      }
      try {
        const trimmed = f.q.trim();
        const hashtag = trimmed.startsWith("#") ? trimmed.slice(1) : undefined;
        const plainQ = trimmed.startsWith("#") ? undefined : trimmed;
        const res = await KingsApi.search({
          q: plainQ,
          hashtag,
          category: f.category || undefined,
          city: f.city.trim() || undefined,
          minPrice: f.minPrice.trim() ? Number(f.minPrice.trim()) : undefined,
          maxPrice: f.maxPrice.trim() ? Number(f.maxPrice.trim()) : undefined,
          cursor: mode === "more" ? cursor : null,
          limit: PAGE_SIZE,
        });
        const page = res.videos || [];
        setResults(prev =>
          mode === "more"
            ? [...(prev || []), ...page.filter(v => !(prev || []).some(p => p.id === v.id))]
            : page
        );
        setCursor(res.nextCursor ?? null);
        setHasMore(!!res.hasMore && !!res.nextCursor);
        if (mode === "reset") Keyboard.dismiss();
      } catch (e) {
        if (mode === "reset") setError(e instanceof Error ? e.message : "Search failed. Please retry.");
      } finally {
        busyRef.current = false;
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [cursor, hasMore]
  );

  // Auto-run when opened with a hashtag / query (e.g. tapping #tag on a video).
  const initialRunRef = useRef(false);
  useEffect(() => {
    if (initialRunRef.current) return;
    initialRunRef.current = true;
    if (initialQ) void runSearch("reset");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openResult = (v: KingsVideo) => {
    nav.navigate("Main", { screen: "Kings", params: { focusVideoId: v.id } });
  };

  /** Toggle a category chip and immediately re-run the search with it. */
  const applyCategory = (key: string) => {
    const next = category === key ? "" : key;
    setCategory(next);
    void runSearch("reset", { category: next });
  };

  const renderResult = ({ item }: { item: KingsVideo }) => (
    <Pressable
      onPress={() => openResult(item)}
      style={[styles.cell, { backgroundColor: colors.surfaceAlt }]}
      accessibilityRole="button"
      accessibilityLabel={item.caption || "Open KINGS"}
    >
      {item.thumbnailUrl ? (
        <Image source={{ uri: item.thumbnailUrl }} style={styles.cellImg} resizeMode="cover" />
      ) : (
        <View style={[styles.cellImg, styles.cellFallback]}>
          <Ionicons name="play-circle-outline" size={26} color={colors.textMuted} />
        </View>
      )}
      <View style={styles.cellPlay}>
        <Ionicons name="play" size={13} color="#fff" />
      </View>
      {item.duration ? (
        <View style={styles.cellDuration}>
          <Text style={styles.cellDurationText} allowFontScaling={false}>
            {item.duration}s
          </Text>
        </View>
      ) : null}
      <Text style={[styles.cellCaption, { color: colors.text }]} numberOfLines={2} allowFontScaling={false}>
        {item.caption || "Untitled KINGS"}
      </Text>
      <Text style={[styles.cellMeta, { color: colors.textMuted }]} numberOfLines={1} allowFontScaling={false}>
        {compactCount(item.counts?.views || 0)} views
      </Text>
      <View style={{ height: 10 }} />
    </Pressable>
  );

  const showSuggestions = results === null && !loading && !error;
  const showEmpty = !!results && results.length === 0 && !loading && !error;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Search KINGS"
        subtitle="Videos, creators & properties"
        onBack={() => goBackSafe(nav)}
      />

      {/* Search bar */}
      <View style={[styles.searchBar, { backgroundColor: colors.chipBg, borderColor: colors.border }]}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search videos, #hashtags, cities…"
          placeholderTextColor={colors.textMuted}
          value={q}
          onChangeText={setQ}
          returnKeyType="search"
          onSubmitEditing={() => void runSearch("reset")}
          autoCapitalize="none"
        />
        {q ? (
          <Pressable onPress={() => setQ("")} hitSlop={8} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => void runSearch("reset")}
          style={[styles.searchBtn, { backgroundColor: colors.primary }]}
          accessibilityRole="button"
          accessibilityLabel="Search"
        >
          <Text style={styles.searchBtnText} allowFontScaling={false}>
            Search
          </Text>
        </Pressable>
      </View>

      {/* Filter row: category chips + city + price */}
      <FlatList
        horizontal
        data={KINGS_CATEGORIES}
        keyExtractor={c => c.key}
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={styles.catRow}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => applyCategory(item.key)}
            style={[
              styles.catChip,
              {
                backgroundColor: category === item.key ? colors.primary : colors.chipBg,
                borderColor: category === item.key ? colors.primary : colors.border,
              },
            ]}
            accessibilityRole="button"
          >
            <Text
              style={[styles.catText, { color: category === item.key ? colors.onPrimary : colors.text }]}
              allowFontScaling={false}
            >
              {item.label}
            </Text>
          </Pressable>
        )}
      />
      <View style={styles.filterRow}>
        <TextInput
          style={[styles.filterInput, { color: colors.text, backgroundColor: colors.chipBg, borderColor: colors.border }]}
          placeholder="City"
          placeholderTextColor={colors.textMuted}
          value={city}
          onChangeText={setCity}
          onEndEditing={() => void runSearch("reset")}
          autoCapitalize="words"
        />
        <TextInput
          style={[styles.filterInput, styles.priceInput, { color: colors.text, backgroundColor: colors.chipBg, borderColor: colors.border }]}
          placeholder="Min ₹"
          placeholderTextColor={colors.textMuted}
          value={minPrice}
          onChangeText={setMinPrice}
          keyboardType="number-pad"
          onEndEditing={() => void runSearch("reset")}
        />
        <TextInput
          style={[styles.filterInput, styles.priceInput, { color: colors.text, backgroundColor: colors.chipBg, borderColor: colors.border }]}
          placeholder="Max ₹"
          placeholderTextColor={colors.textMuted}
          value={maxPrice}
          onChangeText={setMaxPrice}
          keyboardType="number-pad"
          onEndEditing={() => void runSearch("reset")}
        />
      </View>

      {loading && (results === null || results.length === 0) ? (
        <StateView visible kind="loading" />
      ) : error && (!results || results.length === 0) ? (
        <StateView visible kind="error" title="Search failed" message={error} onRetry={() => void runSearch("reset")} />
      ) : showSuggestions ? (
        <View style={styles.suggestWrap}>
          {suggestions?.trending?.length ? (
            <View style={styles.suggestBlock}>
              <Text style={[styles.suggestTitle, { color: colors.text }]}>Trending searches</Text>
              <View style={styles.tagWrap}>
                {suggestions.trending.map(t => (
                  <Pressable
                    key={t}
                    onPress={() => {
                      setQ(t);
                      void runSearch("reset", { q: t });
                    }}
                    style={[styles.suggestChip, { backgroundColor: colors.chipBg, borderColor: colors.border }]}
                    accessibilityRole="button"
                  >
                    <Ionicons name="trending-up" size={13} color={colors.primary} />
                    <Text style={[styles.suggestText, { color: colors.text }]} allowFontScaling={false}>
                      {t}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {suggestions?.recent?.length ? (
            <View style={styles.suggestBlock}>
              <Text style={[styles.suggestTitle, { color: colors.text }]}>Recent searches</Text>
              <View style={styles.tagWrap}>
                {suggestions.recent.map(t => (
                  <Pressable
                    key={t}
                    onPress={() => {
                      setQ(t);
                      void runSearch("reset", { q: t });
                    }}
                    style={[styles.suggestChip, { backgroundColor: colors.chipBg, borderColor: colors.border }]}
                    accessibilityRole="button"
                  >
                    <Ionicons name="time-outline" size={13} color={colors.textMuted} />
                    <Text style={[styles.suggestText, { color: colors.text }]} allowFontScaling={false}>
                      {t}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.suggestBlock}>
            <Text style={[styles.suggestTitle, { color: colors.text }]}>Browse categories</Text>
            <View style={styles.tagWrap}>
              {(suggestions?.categories?.length
                ? suggestions.categories
                : KINGS_CATEGORIES.map(c => ({ key: c.key, label: c.label }))
              ).map(c => (
                <Pressable
                  key={c.key}
                  onPress={() => {
                    setQ("");
                    setCategory(c.key);
                    void runSearch("reset", { q: "", category: c.key });
                  }}
                  style={[styles.suggestChip, { backgroundColor: colors.chipBg, borderColor: colors.border }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="grid-outline" size={13} color={colors.primary} />
                  <Text style={[styles.suggestText, { color: colors.text }]} allowFontScaling={false}>
                    {c.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {!suggestions ? (
            <Text style={[styles.hint, { color: colors.textMuted }]}>
              Type a keyword, #hashtag or city to find KINGS videos.
            </Text>
          ) : null}
        </View>
      ) : showEmpty ? (
        <StateView
          visible
          kind="empty"
          title="No videos found"
          message="Try a different keyword, hashtag or clear the filters."
          actionLabel="Clear filters"
          onAction={() => {
            setQ("");
            setCategory("");
            setCity("");
            setMinPrice("");
            setMaxPrice("");
            setResults(null);
          }}
        />
      ) : (
        <FlatList
          data={results || []}
          keyExtractor={v => v.id}
          numColumns={3}
          renderItem={renderResult}
          contentContainerStyle={{ padding: 8, paddingBottom: 30 }}
          columnWrapperStyle={{ gap: 8 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onEndReached={() => void runSearch("more")}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator style={{ marginVertical: 16 }} color={colors.primary} />
            ) : undefined
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    height: 48,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 0 },
  searchBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  searchBtnText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  catRow: { paddingHorizontal: 14, gap: 8, paddingBottom: 10 },
  catChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  catText: { fontSize: 13, fontWeight: "700" },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  filterInput: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  priceInput: { flex: 0.72 },
  suggestWrap: { paddingHorizontal: 16, gap: 22, paddingTop: 6 },
  suggestBlock: { gap: 10 },
  suggestTitle: { fontSize: 15, fontWeight: "800" },
  tagWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  suggestChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  suggestText: { fontSize: 13.5, fontWeight: "600" },
  hint: { fontSize: 13.5, lineHeight: 20 },
  cell: {
    flex: 1,
    maxWidth: "33.33%",
    borderRadius: 12,
    overflow: "hidden",
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "rgba(128,128,128,0.15)",
  },
  cellImg: { width: "100%", height: 150 },
  cellFallback: { alignItems: "center", justifyContent: "center" },
  cellPlay: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  cellDuration: {
    position: "absolute",
    top: 8,
    left: 6,
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  cellDurationText: { color: "#fff", fontSize: 10.5, fontWeight: "700" },
  cellCaption: { fontSize: 12, fontWeight: "600", paddingHorizontal: 7, paddingTop: 6, lineHeight: 16 },
  cellMeta: { fontSize: 10.5, paddingHorizontal: 7, paddingTop: 2 },
});
