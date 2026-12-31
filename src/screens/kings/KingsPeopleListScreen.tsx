import React, { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { useAuth } from "../../auth/AuthProvider";
import { useAuthGate } from "../../auth/useAuthGate";
import { KingsApi } from "../../lib/api";
import type { KingsPerson } from "../../lib/types";
import { compactCount } from "../../utils/kings";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { StateView } from "../../components/ui/StateView";
import { SmartImage } from "../../components/ui/SmartImage";
import { goBackSafe } from "../../utils/goBack";

/** Followers / Following list of a KINGS creator. */
export function KingsPeopleListScreen() {
  const { colors } = useTheme();
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const requireAuth = useAuthGate();

  const userId: string = String(route.params?.userId || "");
  const mode: "followers" | "following" = route.params?.mode === "following" ? "following" : "followers";
  const title = mode === "followers" ? "Followers" : "Following";
  const { user } = useAuth();
  const myId = String(user?._id || user?.id || "");

  const [people, setPeople] = useState<KingsPerson[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (reset = true, nextCursor: string | null = null, quiet = false) => {
    if (!userId) return;
    if (!quiet) {
      if (reset) setLoading(true);
      else setLoadingMore(true);
    }
    setError(null);
    try {
      const res = mode === "followers"
        ? await KingsApi.followers(userId, reset ? null : nextCursor)
        : await KingsApi.following(userId, reset ? null : nextCursor);
      let page = Array.isArray(res?.people) ? res.people : [];
      // Your own "Following" list is, by definition, everyone you already follow —
      // keeps the button correct even if the API omits isFollowing.
      if (mode === "following" && myId && userId === myId) {
        page = page.map((p) => (p.isSelf ? p : { ...p, isFollowing: true }));
      }
      setPeople((prev) => (reset ? page : [...prev, ...(page.filter((p) => !prev.some((x) => x.id === p.id)))]));
      setCursor(res?.nextCursor ?? null);
      setHasMore(Boolean(res?.hasMore));
    } catch (e: unknown) {
      if (!quiet) setError(e instanceof Error ? e.message : `Couldn't load ${title.toLowerCase()}.`);
    } finally {
      // Always clear loading flags, even on quiet focus refreshes.
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, [userId, mode, title, myId]);

  useEffect(() => {
    void load(true);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load(true, null, true);
    }, [load])
  );

  const toggleFollow = async (person: KingsPerson) => {
    if (person.isSelf) return;
    if (!requireAuth("Sign in to follow creators.")) return;
    setBusyId(person.id);
    try {
      const res = person.isFollowing
        ? await KingsApi.unfollow(person.id)
        : await KingsApi.follow(person.id);
      setPeople((prev) =>
        prev.map((p) =>
          p.id === person.id
            ? { ...p, isFollowing: res.following, counts: { ...p.counts, followers: res.followers } }
            : p
        )
      );
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Couldn't update follow status.";
      requireAuth(msg);
      void load(true, null, true);
    } finally {
      setBusyId(null);
    }
  };

  const renderItem = ({ item }: { item: KingsPerson }) => (
    <Pressable
      onPress={() => nav.navigate("KingsProfile", { id: item.id })}
      style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <SmartImage uri={item.avatar} style={styles.avatar} label={item.name?.slice(0, 1)} />
      <View style={styles.body}>
        <View style={styles.nameLine}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          {item.verified ? <Ionicons name="checkmark-circle" size={14} color={colors.primary} /> : null}
        </View>
        <Text style={[styles.sub, { color: colors.textMuted }]} numberOfLines={1}>
          @{item.username || "user"} · {compactCount(item.counts?.followers)} followers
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
        >
          <Text style={[styles.followText, { color: item.isFollowing ? colors.text : colors.onPrimary }]}>
            {busyId === item.id ? "…" : item.isFollowing ? "Following" : "Follow"}
          </Text>
        </Pressable>
      ) : null}
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      <ScreenHeader title={title} onBack={() => goBackSafe(nav)} />
      {loading ? (
        <StateView visible kind="loading" />
      ) : error ? (
        <StateView visible kind="error" title={`Couldn't load ${title.toLowerCase()}`} message={error} onRetry={() => void load(true)} />
      ) : people.length === 0 ? (
        <StateView
          visible
          kind="empty"
          title={`No ${title.toLowerCase()} yet`}
          message={mode === "followers" ? "When people follow this creator, they'll appear here." : "Follow creators from Search to see them here."}
          actionLabel={mode === "following" ? "Find people" : undefined}
          onAction={mode === "following" ? () => nav.navigate("Main", { screen: "Search" }) : undefined}
        />
      ) : (
        <FlatList
          data={people}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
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
  list: { padding: 14, gap: 8, paddingBottom: 30 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 14, padding: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23 },
  body: { flex: 1, gap: 3 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 4 },
  name: { fontSize: 14.5, fontWeight: "800", flexShrink: 1 },
  sub: { fontSize: 12 },
  followBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7 },
  followText: { fontSize: 12, fontWeight: "800" },
  footer: { alignItems: "center", paddingVertical: 14 },
});
