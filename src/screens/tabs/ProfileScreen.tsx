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
import { BookingApi, KingsApi } from "../../lib/api";
import type { Booking, KingsProfile, KingsVideo } from "../../lib/types";
import { compactCount } from "../../utils/kings";
import { bookingStatusMeta, formatAmount, formatDatePretty, initialsOf } from "../../utils/format";
import { Button } from "../../components/ui/Button";
import { StateView } from "../../components/ui/StateView";
import { SmartImage } from "../../components/ui/SmartImage";

type GridTab = "kings" | "liked" | "saved" | "bookings";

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
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [tab, setTab] = useState<GridTab>("kings");
  const [videos, setVideos] = useState<KingsVideo[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [videosLoading, setVideosLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);

  const userId = !guestMode && user?._id ? String(user._id) : "";

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.profileImage]);

  const load = useCallback(async (reset = true, nextCursor: string | null = null, quiet = false) => {
    if (!userId) {
      setVideosLoading(false);
      return;
    }
    if (!quiet) {
      if (reset) setVideosLoading(true);
      else setLoadingMore(true);
    }
    try {
      const [p, v] = await Promise.all([
        reset ? KingsApi.profile(userId) : Promise.resolve(null),
        KingsApi.userVideos(userId, {
          tab: tab === "bookings" ? "kings" : tab,
          cursor: reset ? null : nextCursor,
        }),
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

  useEffect(() => {
    if (tab !== "bookings" || !user) return;
    let alive = true;
    setBookingsLoading(true);
    setBookingsError(null);
    BookingApi.list()
      .then((res) => {
        if (alive) setBookings(Array.isArray(res?.bookings) ? res.bookings : []);
      })
      .catch((e: unknown) => {
        if (alive) setBookingsError(e instanceof Error ? e.message : "Couldn't load bookings.");
      })
      .finally(() => {
        if (alive) setBookingsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [tab, user, refreshing]);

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

  const renderCell = ({ item }: { item: KingsVideo | { id: string; placeholder: true } }) => {
    if ("placeholder" in item) {
      return (
        <View style={[styles.cell, { backgroundColor: colors.surfaceAlt, alignItems: "center", justifyContent: "center" }]}>
          <Ionicons name="play-outline" size={20} color={colors.border} />
        </View>
      );
    }
    return (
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
  };

  const renderBookingCard = ({ item }: { item: Booking }) => {
    const meta = bookingStatusMeta(item.bookingStatus || item.paymentStatus);
    return (
      <Pressable
        onPress={() => nav.navigate("BookingDetail", { id: String(item._id || item.id) })}
        style={[styles.bookingCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <View style={[styles.bookingIcon, { backgroundColor: colors.chipBg }]}>
          <Ionicons name="calendar-outline" size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[styles.bookingTitle, { color: colors.text }]} numberOfLines={1}>
            {item.propertyTitle || "Booking"}
          </Text>
          <Text style={[styles.bookingSub, { color: colors.textMuted }]} numberOfLines={1}>
            {formatDatePretty(item.bookingDate || item.checkIn)}
            {item.slotLabel ? ` · ${item.slotLabel}` : ""}
          </Text>
          <View style={styles.bookingMetaRow}>
            <Text style={[styles.bookingAmount, { color: colors.text }]}>{formatAmount(item.amount)}</Text>
            <View style={[styles.statusPill, { backgroundColor: meta.bg }]}>
              <Text style={[styles.statusText, { color: meta.color }]}>{meta.label}</Text>
            </View>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={17} color={colors.textMuted} />
      </Pressable>
    );
  };

  const displayName = profile?.name || (!guestMode ? user?.fullName || user?.email || "Your profile" : "Guest");
  const username = profile?.username || String(user?.email || "guest").split("@")[0].toLowerCase();
  const counts = profile?.counts || {};
  const displayGrid: (KingsVideo | { id: string; placeholder: true })[] = videos.length
    ? videos
    : Array.from({ length: 9 }, (_, i) => ({ id: `__ph_${i}`, placeholder: true as const }));
  const isBookingsTab = tab === "bookings";
  const rows: (KingsVideo | { id: string; placeholder: true } | Booking)[] = isBookingsTab ? bookings : displayGrid;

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
        <Pressable onPress={() => nav.navigate("AiChat")} hitSlop={8} style={styles.iconBtn} accessibilityLabel="AI Assistant">
          <Ionicons name="sparkles-outline" size={21} color={colors.primary} />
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
          key={isBookingsTab ? "bookings" : "kings-grid"}
          data={rows}
          keyExtractor={(item) => ("_id" in item ? String(item._id || item.id) : item.id)}
          numColumns={isBookingsTab ? 1 : 3}
          renderItem={({ item }) =>
            isBookingsTab
              ? renderBookingCard({ item: item as Booking })
              : renderCell({ item: item as KingsVideo | { id: string; placeholder: true } })
          }
          columnWrapperStyle={isBookingsTab ? undefined : styles.gridRow}
          contentContainerStyle={[styles.scrollContent, isBookingsTab && { paddingHorizontal: 12, gap: 8 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                if (isBookingsTab) setBookings([]);
                void load(true);
              }}
              tintColor={colors.primary}
            />
          }
          onEndReached={() => {
            if (!isBookingsTab && hasMore && cursor && !loadingMore) void load(false, cursor);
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
                    { key: "bookings", label: "Bookings", icon: "calendar-outline" },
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

              {isBookingsTab ? (
                bookingsLoading ? (
                  <StateView visible kind="loading" full={false} />
                ) : bookingsError ? (
                  <StateView visible kind="error" full={false} title="Couldn't load bookings" message={bookingsError} />
                ) : bookings.length === 0 ? (
                  <StateView
                    visible
                    kind="empty"
                    full={false}
                    title="No bookings yet"
                    message="Your stay and property bookings will appear here."
                    actionLabel="Explore stays"
                    onAction={() => nav.navigate("ToLet")}
                  />
                ) : null
              ) : null}
            </View>
          }
          ListFooterComponent={
            isBookingsTab ? undefined : (
              <View style={styles.footer}>
                {videosLoading ? (
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>Loading KINGS…</Text>
                ) : videos.length === 0 && !error ? (
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                    {tab === "kings"
                      ? "Post a short video of your property or stay to appear here."
                      : tab === "liked"
                        ? "Videos you like will appear here."
                        : "Bookmark KINGS to watch them later."}
                  </Text>
                ) : loadingMore ? (
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>Loading more…</Text>
                ) : null}
              </View>
            )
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
  bookingCard: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 14, padding: 12 },
  bookingIcon: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  bookingTitle: { fontSize: 14.5, fontWeight: "800" },
  bookingSub: { fontSize: 12 },
  bookingMetaRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 3 },
  bookingAmount: { fontSize: 13.5, fontWeight: "900" },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  statusText: { fontSize: 10.5, fontWeight: "800" },
  footer: { alignItems: "center", paddingVertical: 16 },
});
