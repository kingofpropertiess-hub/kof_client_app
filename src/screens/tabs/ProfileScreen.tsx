import React, { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { useAuth } from "../../auth/AuthProvider";
import { useProfilePhoto } from "../../auth/useProfilePhoto";
import { KingsApi } from "../../lib/api";
import type { KingsProfile, KingsVideo } from "../../lib/types";
import { compactCount } from "../../utils/kings";
import { Button } from "../../components/ui/Button";
import { StateView } from "../../components/ui/StateView";
import { SmartImage } from "../../components/ui/SmartImage";
import { initialsOf } from "../../utils/format";

type GridTab = "kings" | "liked" | "saved";

/**
 * Instagram-style profile for the signed-in customer:
 * KINGS grid + Followers / Following counts, with all account/property
 * settings moved to the gear icon → AccountSettings.
 */
export function ProfileScreen() {
  const { colors } = useTheme();
  const nav = useNavigation<any>();
  const { user, guestMode } = useAuth();
  const { uploading: photoUploading, promptPhotoOptions } = useProfilePhoto();

  const [profile, setProfile] = useState<KingsProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [tab, setTab] = useState<GridTab>("kings");
  const [videos, setVideos] = useState<KingsVideo[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [videosLoading, setVideosLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const userId = !guestMode && user?._id ? String(user._id) : "";

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.profileImage]);

  const load = useCallback(async (reset = true, nextCursor: string | null = null, quiet = false) => {
    if (!userId) {
      setLoading(false);
      setVideosLoading(false);
      return;
    }
    if (!quiet) {
      if (reset) {
        setLoading(true);
        setVideosLoading(true);
      } else setLoadingMore(true);
    }
    try {
      const [p, v] = await Promise.all([
        reset ? KingsApi.profile(userId) : Promise.resolve(null),
        KingsApi.userVideos(userId, { tab, cursor: reset ? null : nextCursor }),
      ]);
      if (p?.profile) setProfile(p.profile);
      const page = Array.isArray(v?.videos) ? v.videos : [];
      setVideos((prev) => (reset ? page : [...prev, ...(page.filter((x) => !prev.some((p) => p.id === x.id)))]));
      setCursor(v?.nextCursor ?? null);
      setHasMore(Boolean(v?.hasMore));
      setError(null);
    } catch (e: unknown) {
      if (!quiet) setError(e instanceof Error ? e.message : "Couldn't load profile.");
    } finally {
      // Always clear loading flags, even on quiet focus refreshes.
      setLoading(false);
      setVideosLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, [userId, tab]);

  useEffect(() => {
    void load(true);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load(true, null, true);
    }, [load])
  );

  const shareProfile = async () => {
    try {
      await Share.share({
        title: profile?.name || "King of Properties",
        message: `Check out ${profile?.name || "my profile"} on King of Properties KINGS — real properties, stays and style in short videos.`,
      });
    } catch {}
  };

  const openPhotoOptions = () => {
    if (guestMode || photoUploading) return;
    promptPhotoOptions();
  };

  const avatarPhoto = !guestMode && (profile?.avatar || user?.profileImage) && !avatarFailed
    ? profile?.avatar || user?.profileImage
    : null;

  const renderCell = ({ item }: { item: KingsVideo }) => (
    <Pressable
      onPress={() => nav.navigate("Kings", { focusVideoId: item.id })}
      style={styles.cell}
      accessibilityRole="button"
      accessibilityLabel={item.caption || "Open KINGS"}
    >
      <SmartImage uri={item.thumbnailUrl} style={styles.cellImage} label="KINGS" />
      <View style={styles.cellOverlay}>
        <Ionicons name="play" size={16} color="#fff" />
        <View style={styles.cellLikes}>
          <Ionicons name="heart" size={11} color="#fff" />
          <Text style={styles.cellLikesText}>{compactCount(item.counts?.likes)}</Text>
        </View>
      </View>
    </Pressable>
  );

  const displayName = profile?.name || (!guestMode ? user?.fullName || user?.email || "Your profile" : "Guest");
  const username = profile?.username || String(user?.email || "guest").split("@")[0].toLowerCase();
  const counts = profile?.counts || {};

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1} allowFontScaling={false}>
            {guestMode ? "Profile" : `@${username}`}
          </Text>
          {profile?.verified ? (
            <View style={styles.verifiedRow}>
              <Ionicons name="checkmark-circle" size={13} color={colors.primary} />
              <Text style={[styles.verifiedText, { color: colors.primary }]}>Verified creator</Text>
            </View>
          ) : null}
        </View>
        <Pressable onPress={() => nav.navigate("KingsChatList")} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Messages">
          <Ionicons name="chatbubble-outline" size={22} color={colors.text} />
        </Pressable>
        <Pressable onPress={shareProfile} hitSlop={8} style={styles.iconBtn} accessibilityLabel="Share profile">
          <Ionicons name="share-social-outline" size={21} color={colors.text} />
        </Pressable>
        <Pressable
          onPress={() => nav.navigate("AccountSettings")}
          hitSlop={8}
          style={styles.iconBtn}
          accessibilityLabel="Settings and account"
        >
          <Ionicons name="settings-outline" size={22} color={colors.text} />
        </Pressable>
      </View>

      {guestMode ? (
        <StateView
          visible
          kind="empty"
          title="Sign in to your KINGS profile"
          message="Post property videos, follow creators and build your followers."
        />
      ) : (
        <FlatList
          data={tab === "kings" || tab === "liked" || tab === "saved" ? videos : []}
          keyExtractor={(item) => item.id}
          numColumns={3}
          renderItem={renderCell}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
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
          ListHeaderComponent={
            <View>
              {/* Avatar + identity */}
              <View style={styles.identity}>
                <Pressable
                  onPress={openPhotoOptions}
                  disabled={photoUploading}
                  style={[styles.avatarRing, { borderColor: colors.primary }]}
                  accessibilityLabel="Change profile photo"
                >
                  <View style={[styles.avatar, { backgroundColor: colors.chipBg }]}>
                    {avatarPhoto ? (
                      <Image
                        source={{ uri: avatarPhoto }}
                        style={{ width: "100%", height: "100%", borderRadius: 42 }}
                        resizeMode="cover"
                        onError={() => setAvatarFailed(true)}
                      />
                    ) : (
                      <Text style={[styles.initials, { color: colors.primary }]}>{initialsOf(displayName)}</Text>
                    )}
                  </View>
                </Pressable>
                <View style={styles.identityInfo}>
                  <Text style={[styles.displayName, { color: colors.text }]} numberOfLines={1}>
                    {displayName}
                  </Text>
                  <Text style={[styles.username, { color: colors.textMuted }]} numberOfLines={1}>
                    @{username}
                  </Text>
                  {profile?.location ? (
                    <Text style={[styles.location, { color: colors.textMuted }]} numberOfLines={1}>
                      <Ionicons name="location-outline" size={12} /> {profile.location}
                    </Text>
                  ) : null}
                  {profile?.bio ? (
                    <Text style={[styles.bio, { color: colors.text }]} numberOfLines={2}>
                      {profile.bio}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Instagram-style stats row */}
              <View style={[styles.statsRow, { borderColor: colors.border }]}>
                <Pressable onPress={() => setTab("kings")} style={styles.statItem}>
                  <Text style={[styles.statNum, { color: colors.text }]}>{compactCount(counts.videos)}</Text>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>KINGS</Text>
                </Pressable>
                <Pressable
                  onPress={() => nav.navigate("KingsPeopleList", { userId, mode: "followers" })}
                  style={styles.statItem}
                >
                  <Text style={[styles.statNum, { color: colors.text }]}>{compactCount(counts.followers)}</Text>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>Followers</Text>
                </Pressable>
                <Pressable
                  onPress={() => nav.navigate("KingsPeopleList", { userId, mode: "following" })}
                  style={styles.statItem}
                >
                  <Text style={[styles.statNum, { color: colors.text }]}>{compactCount(counts.following)}</Text>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>Following</Text>
                </Pressable>
              </View>

              {/* Actions */}
              <View style={styles.actions}>
                <Button
                  label="Edit profile"
                  variant="outline"
                  onPress={() => nav.navigate("EditProfile")}
                  style={{ ...styles.actionBtn, borderColor: colors.border }}
                />
                <Button
                  label="Create KINGS"
                  onPress={() => nav.navigate("KingsUpload")}
                  style={styles.actionBtn}
                />
              </View>

              {/* Grid tabs */}
              <View style={[styles.tabs, { borderColor: colors.border }]}>
                {(
                  [
                    { key: "kings", label: "KINGS", icon: "play-circle-outline" },
                    { key: "liked", label: "Liked", icon: "heart-outline" },
                    { key: "saved", label: "Saved", icon: "bookmark-outline" },
                  ] as const
                ).map((t) => {
                  const active = tab === t.key;
                  return (
                    <Pressable
                      key={t.key}
                      onPress={() => setTab(t.key)}
                      style={[styles.tabItem, active && { borderBottomWidth: 2, borderBottomColor: colors.primary }]}
                    >
                      <Ionicons name={t.icon as never} size={17} color={active ? colors.primary : colors.textMuted} />
                      <Text style={[styles.tabLabel, { color: active ? colors.primary : colors.textMuted }]}>
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {loading || videosLoading ? (
                <StateView visible kind="loading" full={false} />
              ) : error ? (
                <StateView visible kind="error" full={false} title="Couldn't load profile" message={error} onRetry={() => void load(true)} />
              ) : videos.length === 0 ? (
                <StateView
                  visible
                  kind="empty"
                  full={false}
                  title={tab === "kings" ? "No KINGS yet" : tab === "liked" ? "No liked KINGS yet" : "No saved KINGS yet"}
                  message={
                    tab === "kings"
                      ? "Post a short video of your property or stay to appear here."
                      : tab === "liked"
                        ? "Videos you like will show up here."
                        : "Bookmark KINGS to watch them later."
                  }
                  actionLabel={tab === "kings" ? "Create a KINGS" : undefined}
                  onAction={tab === "kings" ? () => nav.navigate("KingsUpload") : undefined}
                />
              ) : null}
            </View>
          }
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
  topBar: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 14, paddingVertical: 10 },
  headerTitle: { fontSize: 20, fontWeight: "900", letterSpacing: -0.3 },
  verifiedRow: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 2 },
  verifiedText: { fontSize: 11, fontWeight: "700" },
  iconBtn: { padding: 6 },
  scrollContent: { paddingBottom: 30 },
  identity: { flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 16 },
  avatarRing: { width: 90, height: 90, borderRadius: 45, borderWidth: 2, padding: 3 },
  avatar: { flex: 1, borderRadius: 42, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  initials: { fontSize: 28, fontWeight: "900" },
  identityInfo: { flex: 1, gap: 3 },
  displayName: { fontSize: 18, fontWeight: "900" },
  username: { fontSize: 13.5 },
  location: { fontSize: 12 },
  bio: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  statsRow: { flexDirection: "row", marginHorizontal: 16, borderWidth: 1, borderRadius: 14, paddingVertical: 12 },
  statItem: { flex: 1, alignItems: "center", gap: 2 },
  statNum: { fontSize: 19, fontWeight: "900" },
  statLabel: { fontSize: 11.5, fontWeight: "700" },
  actions: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingVertical: 14 },
  actionBtn: { flex: 1, height: 40, borderRadius: 10 },
  tabs: { flexDirection: "row", borderTopWidth: 1, borderBottomWidth: 1 },
  tabItem: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12 },
  tabLabel: { fontSize: 12.5, fontWeight: "800", letterSpacing: 0.6 },
  gridRow: { gap: 2 },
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
