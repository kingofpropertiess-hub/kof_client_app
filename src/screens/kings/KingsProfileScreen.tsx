import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { useAuthGate } from "../../auth/useAuthGate";
import { KingsApi } from "../../lib/api";
import { KINGS_REPORT_REASONS, compactCount, moderationPill } from "../../utils/kings";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { StateView } from "../../components/ui/StateView";
import type { KingsProfile, KingsVideo } from "../../lib/types";
import { goBackSafe } from "../../utils/goBack";

type TabKey = "kings" | "saved";

/** KINGS creator profile: counts (incl. total Likes), follow/message, and video grid tabs. */
export function KingsProfileScreen() {
  const { colors } = useTheme();
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const requireAuth = useAuthGate();

  const userId: string = String(route.params?.id || "");

  const [profile, setProfile] = useState<KingsProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("kings");
  const [videos, setVideos] = useState<KingsVideo[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [videosLoading, setVideosLoading] = useState(true);
  const [videosError, setVideosError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await KingsApi.profile(userId);
      setProfile(res.profile);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load profile");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const loadVideos = useCallback(
    async (mode: "reset" | "more", tabKey: TabKey) => {
      if (mode === "more" && (!hasMore || !cursor)) return;
      if (mode === "reset") {
        setVideosLoading(true);
        setVideosError(null);
        setVideos([]);
      } else {
        setLoadingMore(true);
      }
      try {
        const res = await KingsApi.userVideos(userId, {
          tab: tabKey,
          cursor: mode === "more" ? cursor : null,
        });
        const page = res.videos || [];
        setVideos(prev => (mode === "more" ? [...prev, ...page.filter(v => !prev.some(p => p.id === v.id))] : page));
        setCursor(res.nextCursor ?? null);
        setHasMore(!!res.hasMore && !!res.nextCursor);
      } catch (e) {
        if (mode === "reset") setVideosError(e instanceof Error ? e.message : "Couldn't load videos");
      } finally {
        setVideosLoading(false);
        setLoadingMore(false);
      }
    },
    [userId, cursor, hasMore]
  );

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    setCursor(null);
    setHasMore(true);
    void loadVideos("reset", tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, userId]);

  const toggleFollow = async () => {
    if (!profile) return;
    if (!requireAuth("Sign in to follow creators.")) return;
    const following = !profile.isFollowing;
    setFollowBusy(true);
    setProfile(p => (p ? { ...p, isFollowing: following } : p));
    try {
      const res = following ? await KingsApi.follow(profile.id) : await KingsApi.unfollow(profile.id);
      setProfile(p =>
        p
          ? {
              ...p,
              isFollowing: res.following,
              counts: { ...p.counts, followers: res.followers },
            }
          : p
      );
    } catch (e) {
      setProfile(p => (p ? { ...p, isFollowing: !following } : p));
      Alert.alert("Couldn't update", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setFollowBusy(false);
    }
  };

  const shareProfile = async () => {
    if (!profile) return;
    try {
      await Share.share({
        message: `${profile.name}${profile.username ? ` (@${profile.username})` : ""} posts property KINGS on King of Properties — take a look!`,
        title: profile.name,
      });
    } catch {
      // User dismissed the share sheet.
    }
  };

  const reportProfile = () => {
    if (!requireAuth("Sign in to report this creator.")) return;
    // The API reports individual videos — pick the creator's latest one.
    const targetId = videos[0]?.id;
    if (!targetId) {
      Alert.alert("Nothing to report", "This creator hasn't posted a video yet.");
      return;
    }
    Alert.alert(
      "Report creator",
      "Why are you reporting this account?",
      [
        ...KINGS_REPORT_REASONS.map(reason => ({
          text: reason,
          onPress: () => {
            KingsApi.report(targetId, {
              reason,
              description: `Profile: ${profile?.username || profile?.name || userId}`,
            })
              .then(() => Alert.alert("Thanks", "Our team will review this account."))
              .catch(err =>
                Alert.alert("Couldn't report", err instanceof Error ? err.message : "Please try again.")
              );
          },
        })),
        { text: "Cancel", style: "cancel" as const },
      ],
      { cancelable: true }
    );
  };

  const blockProfile = () => {
    if (!profile) return;
    if (!requireAuth("Sign in to block this creator.")) return;
    Alert.alert(
      `Block ${profile.name}?`,
      "You won't see their KINGS and they can't message you. Blocking removes any follows between you.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Block",
          style: "destructive",
          onPress: () => {
            KingsApi.block(profile.id)
              .then(() => {
                setProfile(p => (p ? { ...p, isBlockedByMe: true, isFollowing: false } : p));
                setVideos([]);
                Alert.alert("Blocked", `${profile.name} has been blocked.`);
              })
              .catch(err =>
                Alert.alert("Couldn't block", err instanceof Error ? err.message : "Please try again.")
              );
          },
        },
      ]
    );
  };

  const openMoreMenu = () => {
    Alert.alert(
      "Creator options",
      undefined,
      [
        { text: "Share profile", onPress: () => void shareProfile() },
        { text: "Report", style: "destructive", onPress: reportProfile },
        { text: "Block", style: "destructive", onPress: blockProfile },
        { text: "Cancel", style: "cancel" },
      ],
      { cancelable: true }
    );
  };

  const startChat = async () => {
    if (!profile) return;
    if (!requireAuth("Sign in to message creators.")) return;
    try {
      const res = await KingsApi.createConversation(profile.id, profile.role);
      nav.navigate("KingsChat", {
        conversationId: res.id || res.conversation?.id,
        peer: {
          id: profile.id,
          name: profile.name,
          avatar: profile.avatar,
          role: profile.role,
        },
      });
    } catch (e) {
      Alert.alert("Couldn't start chat", e instanceof Error ? e.message : "Please try again.");
    }
  };

  const openVideo = (v: KingsVideo) => {
    nav.navigate("Main", { screen: "Kings", params: { focusVideoId: v.id } });
  };

  const isSelf = !!profile?.isSelf;

  if (loading) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        <ScreenHeader title="KINGS profile" onBack={() => goBackSafe(nav)} />
        <StateView visible kind="loading" />
      </SafeAreaView>
    );
  }

  if (error || !profile) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        <ScreenHeader title="KINGS profile" onBack={() => goBackSafe(nav)} />
        <StateView
          visible
          kind="error"
          title="Couldn't load profile"
          message={error || "Not found"}
          onRetry={() => void loadProfile()}
        />
      </SafeAreaView>
    );
  }

  const counts = profile.counts || {};

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title={profile.name}
        subtitle={profile.username ? `@${profile.username}` : undefined}
        onBack={() => goBackSafe(nav)}
        right={
          <View style={{ flexDirection: "row", gap: 4 }}>
            <Pressable onPress={() => void shareProfile()} hitSlop={8} style={styles.headBtn} accessibilityLabel="Share profile">
              <Ionicons name="share-outline" size={21} color={colors.text} />
            </Pressable>
            {!isSelf ? (
              <Pressable onPress={openMoreMenu} hitSlop={8} style={styles.headBtn} accessibilityLabel="Creator options">
                <Ionicons name="ellipsis-horizontal" size={21} color={colors.text} />
              </Pressable>
            ) : null}
          </View>
        }
      />

      <FlatList
        data={videos}
        keyExtractor={v => v.id}
        numColumns={3}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => openVideo(item)}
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
              <Ionicons name="play" size={12} color="#fff" />
            </View>
            {isSelf && item.moderationStatus && item.moderationStatus !== "published" ? (
              <View style={[styles.pill, { backgroundColor: moderationPill(item.moderationStatus).bg }]}>
                <Text
                  style={[styles.pillText, { color: moderationPill(item.moderationStatus).color }]}
                  allowFontScaling={false}
                >
                  {moderationPill(item.moderationStatus).label}
                </Text>
              </View>
            ) : null}
          </Pressable>
        )}
        columnWrapperStyle={{ gap: 8 }}
        contentContainerStyle={{ paddingBottom: 30 }}
        showsVerticalScrollIndicator={false}
        onEndReached={() => void loadVideos("more", tab)}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 16 }}>
            {/* Identity block */}
            <View style={styles.identity}>
              {profile.avatar ? (
                <Image source={{ uri: profile.avatar }} style={styles.avatar} resizeMode="cover" />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: colors.surfaceAlt }]}>
                  <Ionicons name="person" size={34} color={colors.textMuted} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={[styles.name, { color: colors.text }]} numberOfLines={1} allowFontScaling={false}>
                    {profile.name}
                  </Text>
                  {profile.verified ? (
                    <Ionicons name="checkmark-badge" size={17} color={colors.primary} />
                  ) : null}
                </View>
                {profile.username ? (
                  <Text style={[styles.username, { color: colors.textMuted }]} numberOfLines={1} allowFontScaling={false}>
                    @{profile.username}
                  </Text>
                ) : null}
                {profile.location ? (
                  <View style={styles.locRow}>
                    <Ionicons name="location-sharp" size={13} color={colors.textMuted} />
                    <Text style={[styles.loc, { color: colors.textMuted }]} numberOfLines={1} allowFontScaling={false}>
                      {profile.location}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            {profile.bio ? (
              <Text style={[styles.bio, { color: colors.text }]} allowFontScaling={false}>
                {profile.bio}
              </Text>
            ) : null}

            {/* Counts */}
            <View style={[styles.countsRow, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
              {[
                { label: "KINGS", value: counts.videos },
                { label: "Followers", value: counts.followers },
                { label: "Likes", value: counts.totalLikes },
                { label: "Following", value: counts.following },
              ].map(c => (
                <View key={c.label} style={styles.countItem}>
                  <Text style={[styles.countValue, { color: colors.text }]} allowFontScaling={false}>
                    {compactCount(c.value)}
                  </Text>
                  <Text style={[styles.countLabel, { color: colors.textMuted }]} allowFontScaling={false}>
                    {c.label}
                  </Text>
                </View>
              ))}
            </View>

            {/* Actions */}
            <View style={styles.actionsRow}>
              {!isSelf ? (
                <>
                  <Pressable
                    onPress={() => void toggleFollow()}
                    disabled={followBusy}
                    style={[
                      styles.followBtn,
                      {
                        backgroundColor: profile.isFollowing ? colors.chipBg : colors.primary,
                        borderColor: profile.isFollowing ? colors.border : colors.primary,
                        opacity: followBusy ? 0.7 : 1,
                      },
                    ]}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        styles.followText,
                        { color: profile.isFollowing ? colors.text : colors.onPrimary },
                      ]}
                      allowFontScaling={false}
                    >
                      {profile.isFollowing ? "Following" : "Follow"}
                    </Text>
                  </Pressable>
                  {/* Customers can only view vendor profiles — no chat with partners. */}
                  {profile.role !== "vendor" ? (
                    <Pressable
                      onPress={() => void startChat()}
                      style={[styles.msgBtn, { borderColor: colors.border }]}
                      accessibilityRole="button"
                    >
                      <Ionicons name="chatbubble-outline" size={16} color={colors.text} />
                      <Text style={[styles.msgText, { color: colors.text }]} allowFontScaling={false}>
                        Message
                      </Text>
                    </Pressable>
                  ) : null}
                </>
              ) : (
                <Pressable
                  onPress={() => nav.navigate("KingsUpload")}
                  style={[styles.followBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="add" size={17} color={colors.onPrimary} />
                  <Text style={[styles.followText, { color: colors.onPrimary }]} allowFontScaling={false}>
                    New KINGS
                  </Text>
                </Pressable>
              )}
            </View>

            {profile.isBlockedByMe ? (
              <View style={[styles.blockedBanner, { backgroundColor: colors.chipBg }]}>
                <Ionicons name="ban" size={15} color={colors.danger} />
                <Text style={[styles.blockedText, { color: colors.textMuted }]} allowFontScaling={false}>
                  You've blocked this creator.
                </Text>
                <Pressable
                  onPress={() => {
                    KingsApi.unblock(profile.id)
                      .then(() => setProfile(p => (p ? { ...p, isBlockedByMe: false } : p)))
                      .catch(err =>
                        Alert.alert("Couldn't unblock", err instanceof Error ? err.message : "Please try again.")
                      );
                  }}
                  hitSlop={8}
                >
                  <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 12.5 }}>Unblock</Text>
                </Pressable>
              </View>
            ) : null}

            {/* Tabs */}
            <View style={[styles.tabsRow, { borderBottomColor: colors.border }]}>
              <TabBtn label="KINGS" active={tab === "kings"} onPress={() => setTab("kings")} colors={colors} />
              {isSelf ? (
                <>
                  <TabBtn label="Saved" active={tab === "saved"} onPress={() => setTab("saved")} colors={colors} />
                </>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          videosLoading ? (
            <View style={{ paddingVertical: 40 }}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : videosError ? (
            <StateView
              visible
              kind="error"
              title="Couldn't load videos"
              message={videosError}
              onRetry={() => void loadVideos("reset", tab)}
              style={{ backgroundColor: colors.background, marginTop: 20 }}
            />
          ) : (
            <StateView
              visible
              kind="empty"
              title={tab === "kings" ? "No KINGS yet" : "No saved videos yet"}
              message={
                tab === "kings"
                  ? isSelf
                    ? "Record your first property tour and publish it."
                    : "This creator hasn't posted a KINGS yet."
                  : "Videos you save will show up here."
              }
              actionLabel={tab === "kings" && isSelf ? "Create a KINGS" : undefined}
              onAction={tab === "kings" && isSelf ? () => nav.navigate("KingsUpload") : undefined}
              style={{ backgroundColor: colors.background, marginTop: 20 }}
            />
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={{ marginVertical: 14 }} color={colors.primary} />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

function TabBtn({
  label,
  active,
  onPress,
  colors,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  colors: { primary: string; text: string; textMuted: string };
}) {
  return (
    <Pressable onPress={onPress} style={styles.tabBtn} accessibilityRole="tab" accessibilityState={{ selected: active }}>
      <Text
        style={[styles.tabLabel, { color: active ? colors.primary : colors.textMuted }]}
        allowFontScaling={false}
      >
        {label}
      </Text>
      <View style={[styles.tabUnderline, active && { backgroundColor: colors.primary }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  identity: { flexDirection: "row", alignItems: "center", gap: 14, paddingTop: 6 },
  avatar: { width: 78, height: 78, borderRadius: 39 },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { fontSize: 19, fontWeight: "900", flexShrink: 1 },
  username: { fontSize: 13.5, marginTop: 2 },
  locRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  loc: { fontSize: 12.5 },
  bio: { fontSize: 14, lineHeight: 20, marginTop: 12 },
  countsRow: {
    flexDirection: "row",
    marginTop: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    paddingVertical: 12,
  },
  countItem: { flex: 1, alignItems: "center", gap: 2 },
  countValue: { fontSize: 17, fontWeight: "900" },
  countLabel: { fontSize: 11.5, fontWeight: "600" },
  actionsRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  followBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  followText: { fontSize: 15, fontWeight: "800" },
  msgBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  msgText: { fontSize: 15, fontWeight: "700" },
  blockedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    marginTop: 12,
  },
  blockedText: { flex: 1, fontSize: 13, fontWeight: "600" },
  tabsRow: { flexDirection: "row", marginTop: 16, borderBottomWidth: 1 },
  tabBtn: { flex: 1, alignItems: "center", paddingTop: 10 },
  tabLabel: { fontSize: 14.5, fontWeight: "800" },
  tabUnderline: { height: 3, width: 34, borderRadius: 2, backgroundColor: "transparent", marginTop: 8 },
  cell: {
    flex: 1,
    maxWidth: "33.33%",
    borderRadius: 10,
    overflow: "hidden",
    marginBottom: 8,
    aspectRatio: 0.72,
  },
  cellImg: { width: "100%", height: "100%" },
  cellFallback: { alignItems: "center", justifyContent: "center" },
  cellPlay: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    position: "absolute",
    left: 5,
    top: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pillText: { fontSize: 9.5, fontWeight: "800" },
});
