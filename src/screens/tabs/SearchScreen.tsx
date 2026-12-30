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
import type { KingsPerson } from "../../lib/types";
import { compactCount } from "../../utils/kings";
import { StateView } from "../../components/ui/StateView";
import { SmartImage } from "../../components/ui/SmartImage";

/**
 * Instagram-style Search tab: search people/creators and follow them directly,
 * or switch to KINGS video search.
 */
export function SearchScreen() {
  const { colors } = useTheme();
  const nav = useNavigation<any>();
  const requireAuth = useAuthGate();

  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [segment, setSegment] = useState<"people" | "videos">("people");
  const [people, setPeople] = useState<KingsPerson[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Debounce typing so we don't hit the live API on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const load = useCallback(async (reset = true, nextCursor: string | null = null, quiet = false) => {
    if (segment !== "people") return;
    if (!quiet) {
      if (reset) setLoading(true);
      else setLoadingMore(true);
    }
    setError(null);
    try {
      const res = await KingsApi.searchUsers(debounced || undefined, reset ? null : nextCursor);
      setPeople((prev) => (reset ? res.users || [] : [...prev, ...(res.users || [])]));
      setCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } catch (e: unknown) {
      if (!quiet) setError(e instanceof Error ? e.message : "Couldn't search people.");
    } finally {
      if (!quiet) {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    }
  }, [debounced, segment]);

  useEffect(() => {
    void load(true);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      if (segment === "people") void load(true, null, true);
    }, [load, segment])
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
      // Refresh to resync with server state.
      void load(true, null, true);
      requireAuth(msg);
    } finally {
      setBusyId(null);
    }
  };

  const renderPerson = ({ item }: { item: KingsPerson }) => (
    <Pressable
      onPress={() => nav.navigate("KingsProfile", { id: item.id })}
      style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <SmartImage uri={item.avatar} style={styles.avatar} label={item.name?.slice(0, 1)} />
      <View style={styles.rowBody}>
        <View style={styles.nameLine}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          {item.verified ? (
            <Ionicons name="checkmark-circle" size={14} color={colors.primary} />
          ) : null}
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
          <Text
            style={[
              styles.followText,
              { color: item.isFollowing ? colors.text : colors.onPrimary },
            ]}
          >
            {busyId === item.id ? "…" : item.isFollowing ? "Following" : "Follow"}
          </Text>
        </Pressable>
      ) : null}
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      {/* Search bar */}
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
        <View style={styles.segments}>
          <Pressable
            onPress={() => setSegment("people")}
            style={[styles.segment, segment === "people" && { backgroundColor: colors.primary }]}
          >
            <Text style={[styles.segmentText, { color: segment === "people" ? colors.onPrimary : colors.textMuted }]}>
              People
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSegment("videos")}
            style={[styles.segment, segment === "videos" && { backgroundColor: colors.primary }]}
          >
            <Text style={[styles.segmentText, { color: segment === "videos" ? colors.onPrimary : colors.textMuted }]}>
              KINGS videos
            </Text>
          </Pressable>
        </View>
      </View>

      {segment === "videos" ? (
        <View style={styles.switchWrap}>
          <StateView
            visible
            kind="empty"
            full={false}
            title="Search KINGS videos"
            message="Find videos by caption, hashtag, city, price or category."
            actionLabel="Open video search"
            onAction={() => nav.navigate("KingsSearch", { q: debounced || undefined })}
          />
        </View>
      ) : loading ? (
        <StateView visible kind="loading" />
      ) : error ? (
        <StateView visible kind="error" title="Couldn't search" message={error} onRetry={() => void load(true)} />
      ) : people.length === 0 ? (
        <StateView
          visible
          kind="empty"
          title={debounced ? "No people found" : "No creators yet"}
          message={debounced ? "Try a different name or username." : "Suggested people will appear here."}
        />
      ) : (
        <FlatList
          data={people}
          keyExtractor={(item) => item.id}
          renderItem={renderPerson}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load(true);
              }}
              tintColor={colors.primary}
            />
          }
          onEndReached={() => {
            if (hasMore && cursor && !loadingMore) void load(false, cursor);
          }}
          onEndReachedThreshold={0.6}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footer}>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>Loading more…</Text>
              </View>
            ) : undefined
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, borderBottomWidth: 1, gap: 10 },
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
  segments: { flexDirection: "row", gap: 8 },
  segment: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18, backgroundColor: "rgba(128,128,128,0.12)" },
  segmentText: { fontSize: 12.5, fontWeight: "700" },
  list: { padding: 14, gap: 8, paddingBottom: 30 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 14, padding: 12 },
  avatar: { width: 50, height: 50, borderRadius: 25 },
  rowBody: { flex: 1, gap: 2 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 4 },
  name: { fontSize: 14.5, fontWeight: "800", flexShrink: 1 },
  username: { fontSize: 12.5 },
  meta: { fontSize: 11.5, marginTop: 2 },
  followBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  followText: { fontSize: 12.5, fontWeight: "800" },
  switchWrap: { flex: 1, justifyContent: "center" },
  footer: { alignItems: "center", paddingVertical: 14 },
});
