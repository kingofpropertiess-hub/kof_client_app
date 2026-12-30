import React, { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { useAuthGate } from "../../auth/useAuthGate";
import { KingsApi } from "../../lib/api";
import type { KingsPerson, KingsVideo } from "../../lib/types";
import { compactCount } from "../../utils/kings";
import { StateView } from "../../components/ui/StateView";
import { SmartImage } from "../../components/ui/SmartImage";

/**
 * Instagram-style Search tab:
 *  - Empty query → trending KINGS in a 3-column reels grid (cursor paged)
 *  - Typing a name → people results at the top with Follow / Following,
 *    plus KINGS videos matching the query below.
 */
export function SearchScreen() {
  const { colors } = useTheme();
  const nav = useNavigation<any>();
  const requireAuth = useAuthGate();

  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  // Trending reels grid (default view)
  const [videos, setVideos] = useState<KingsVideo[]>([]);
  const [videoCursor, setVideoCursor] = useState<string | null>(null);
  const [hasMoreVideos, setHasMoreVideos] = useState(false);
  const [videosLoading, setVideosLoading] = useState(true);
  const [loadingMoreVideos, setLoadingMoreVideos] = useState(false);

  // People + matching videos when searching
  const [people, setPeople] = useState<KingsPerson[]>([]);
  const [foundVideos, setFoundVideos] = useState<KingsVideo[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const loadTrending = useCallback(async (reset = true, nextCursor: string | null = null) => {
    if (reset) setVideosLoading(true);
    else setLoadingMoreVideos(true);
    setError(null);
    try {
      const res = await KingsApi.feed({ type: "trending", cursor: reset ? null : nextCursor });
      const page = Array.isArray(res?.videos) ? res.videos : [];
      setVideos((prev) => (reset ? page : [...prev, ...page.filter((v) => !prev.some((p) => p.id === v.id))]));
      setVideoCursor(res?.nextCursor ?? null);
      setHasMoreVideos(Boolean(res?.hasMore));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Couldn't load trending KINGS.");
    } finally {
      setVideosLoading(false);
      setLoadingMoreVideos(false);
      setRefreshing(false);
    }
  }, []);

  const runSearch = useCallback(async (q: string) => {
    if (!q) {
      setPeople([]);
      setFoundVideos([]);
      return;
    }
    setSearchLoading(true);
    setError(null);
    try {
      const [users, vids] = await Promise.allSettled([
        KingsApi.searchUsers(q),
        KingsApi.search({ q, limit: 30 }),
      ]);
      setPeople(users.status === "fulfilled" ? users.value?.users || [] : []);
      setFoundVideos(vids.status === "fulfilled" ? vids.value?.videos || [] : []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Couldn't search.");
    } finally {
      setSearchLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounced) void runSearch(debounced);
    else void loadTrending(true);
  }, [debounced, loadTrending, runSearch]);

  useFocusEffect(
    useCallback(() => {
      if (!debounced) void loadTrending(true);
    }, [debounced, loadTrending])
  );

  const toggleFollow = async (person: KingsPerson) => {
    if (person.isSelf) return;
    if (!requireAuth("Sign in to follow creators and friends.")) return;
    setBusyId(person.id);
    try {
      const res = person.isFollowing
        ? await KingsApi.unfollow(person.id)
        : await KingsApi.follow(person.id);
      setPeople((prev) =>
        prev.map((p) =>
          p.id === person.id
            ? {
                ...p,
                isFollowing: res.following,
                counts: { ...p.counts, followers: res.followers },
              }
            : p
        )
      );
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Couldn't update follow status.";
      requireAuth(msg);
      void runSearch(debounced);
    } finally {
      setBusyId(null);
    }
  };

  const renderVideoCell = (item: KingsVideo) => (
    <Pressable
      onPress={() => nav.navigate("Kings", { focusVideoId: item.id })}
      style={styles.cell}
      accessibilityRole="button"
      accessibilityLabel={item.caption || "Open KINGS"}
    >
      <SmartImage uri={item.thumbnailUrl} style={styles.cellImage} label="KINGS" />
      <View style={styles.cellOverlay}>
        <Ionicons name="play" size={15} color="#fff" />
        <View style={styles.cellLikes}>
          <Ionicons name="heart" size={11} color="#fff" />
          <Text style={styles.cellLikesText}>{compactCount(item.counts?.likes)}</Text>
        </View>
      </View>
    </Pressable>
  );

  const renderPerson = ({ item }: { item: KingsPerson }) => (
    <Pressable
      key={item.id}
      onPress={() => nav.navigate("KingsProfile", { id: item.id })}
      style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <SmartImage uri={item.avatar} style={styles.avatar} label={item.name?.slice(0, 1)} />
      <View style={styles.rowBody}>
        <View style={styles.nameLine}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          {item.verified ? <Ionicons name="checkmark-circle" size={14} color={colors.primary} /> : null}
        </View>
        <Text style={[styles.username, { color: colors.textMuted }]} numberOfLines={1}>
          @{item.username || "user"}
          {item.location ? ` · ${item.location}` : ""}
        </Text>
        <Text style={[styles.meta, { color: colors.textMuted }]}>
          {compactCount(item.counts?.followers)} followers · {compactCount(item.counts?.videos)} KINGS
        </Text>
      </View>
      {!item.isSelf ? (
        <Pressable
          onPress={() => void toggleFollow(item)}
          disabled={busyId === item.id}
          style={[
            styles.followBtn,
            {
              backgroundColor: item.isFollowing ? colors.chipBg : colors.primary,
              borderColor: item.isFollowing ? colors.border : colors.primary,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={item.isFollowing ? "Unfollow" : "Follow"}
        >
          <Text style={[styles.followText, { color: item.isFollowing ? colors.text : colors.onPrimary }]}>
            {busyId === item.id ? "…" : item.isFollowing ? "Following" : "Follow"}
          </Text>
        </Pressable>
      ) : null}
    </Pressable>
  );

  const gridData = debounced ? foundVideos : videos;
  // Empty 3-column tiles while loading or when there are no KINGS yet (Insta-style).
  const displayGrid: (KingsVideo | { id: string; placeholder: true })[] = gridData.length
    ? gridData
    : Array.from({ length: 12 }, (_, i) => ({ id: `__placeholder_${i}`, placeholder: true as const }));
  const gridBusy = debounced ? searchLoading : videosLoading;

  const renderGridItem = ({ item }: { item: KingsVideo | { id: string; placeholder: true } }) => {
    if ("placeholder" in item) {
      return (
        <View style={[styles.cell, { backgroundColor: colors.surfaceAlt, alignItems: "center", justifyContent: "center" }]}>
          <Ionicons name="play-outline" size={20} color={colors.border} />
        </View>
      );
    }
    return renderVideoCell(item);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      {/* Search bar — people search lives here, separate from the trending grid */}
      <View style={[styles.header, { borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Search</Text>
        <View style={[styles.searchBox, { backgroundColor: colors.chipBg }]}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search people, creators, friends…"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            style={[styles.input, { color: colors.text }]}
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} hitSlop={6} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <FlatList
        data={displayGrid}
        keyExtractor={(item) => item.id}
        numColumns={3}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              if (debounced) void runSearch(debounced);
              else {
                setRefreshing(true);
                void loadTrending(true);
              }
            }}
            tintColor={colors.primary}
          />
        }
        onEndReached={() => {
          if (!debounced && hasMoreVideos && videoCursor && !loadingMoreVideos) {
            void loadTrending(false, videoCursor);
          }
        }}
        onEndReachedThreshold={0.6}
        ListHeaderComponent={
          <View>
            {debounced ? (
              <>
                <Text style={[styles.section, { color: colors.text }]}>People</Text>
                {searchLoading ? (
                  <Text style={[styles.hint, { color: colors.textMuted }]}>Searching…</Text>
                ) : people.length === 0 ? (
                  <Text style={[styles.hint, { color: colors.textMuted }]}>No people matched “{debounced}”.</Text>
                ) : (
                  <View style={styles.peopleList}>{people.map((p) => renderPerson({ item: p }))}</View>
                )}
                <Text style={[styles.section, { color: colors.text }]}>KINGS videos</Text>
                {foundVideos.length === 0 && !searchLoading ? (
                  <Text style={[styles.hint, { color: colors.textMuted }]}>No videos matched “{debounced}”.</Text>
                ) : null}
              </>
            ) : (
              <Text style={[styles.section, { color: colors.text }]}>Trending KINGS</Text>
            )}
            {error ? (
              <StateView visible kind="error" full={false} title="Couldn't load" message={error} onRetry={() => (debounced ? void runSearch(debounced) : void loadTrending(true))} />
            ) : null}
            {!error && gridData.length === 0 ? (
              <Text style={[styles.hint, { color: colors.textMuted, textAlign: "center", paddingTop: 12 }]}>
                {debounced
                  ? "No KINGS videos matched your search."
                  : gridBusy
                    ? "Loading trending KINGS…"
                    : "Trending KINGS will appear here."}
              </Text>
            ) : null}
          </View>
        }
        ListFooterComponent={
          !debounced && loadingMoreVideos ? (
            <View style={styles.footer}>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>Loading more…</Text>
            </View>
          ) : undefined
        }
        renderItem={renderGridItem}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, borderBottomWidth: 1, gap: 8 },
  title: { fontSize: 24, fontWeight: "900", letterSpacing: -0.4 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
  },
  input: { flex: 1, fontSize: 14 },
  list: { paddingBottom: 30 },
  section: { fontSize: 15, fontWeight: "900", paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8 },
  hint: { fontSize: 12.5, paddingHorizontal: 12, paddingBottom: 10 },
  peopleList: { paddingHorizontal: 12, gap: 8, paddingBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 14, padding: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23 },
  rowBody: { flex: 1, gap: 2 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 4 },
  name: { fontSize: 14.5, fontWeight: "800", flexShrink: 1 },
  username: { fontSize: 12.5 },
  meta: { fontSize: 11.5, marginTop: 2 },
  followBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7 },
  followText: { fontSize: 12.5, fontWeight: "800" },
  gridRow: { gap: 2, paddingHorizontal: 2 },
  cell: { flex: 1, aspectRatio: 3 / 4, margin: 1, overflow: "hidden", backgroundColor: "#111" },
  cellImage: { width: "100%", height: "100%" },
  cellOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.22)",
    justifyContent: "space-between",
    alignItems: "flex-end",
    padding: 6,
  },
  cellLikes: { flexDirection: "row", alignItems: "center", gap: 3 },
  cellLikesText: { color: "#fff", fontSize: 10.5, fontWeight: "800" },
  footer: { alignItems: "center", paddingVertical: 14 },
});
