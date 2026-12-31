import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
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
import { BookingApi, KingsApi, StyleApi } from "../../lib/api";
import type { Booking, KingsProfile, KingsVideo } from "../../lib/types";
import { compactCount } from "../../utils/kings";
import { bookingStatusMeta, formatAmount, formatDatePretty, initialsOf } from "../../utils/format";
import { Button } from "../../components/ui/Button";
import { DropdownSelect, type DropdownOption } from "../../components/ui/DropdownSelect";
import { StateView } from "../../components/ui/StateView";
import { SmartImage } from "../../components/ui/SmartImage";

type GridTab = "kings" | "saved" | "bookings";
type BookingCategory = "all" | "stays" | "rentals" | "style";
type BookingStatus = "All" | "Confirmed" | "Pending" | "Completed" | "Cancelled";

interface BookingRow {
  id: string;
  category: Exclude<BookingCategory, "all">;
  status: BookingStatus;
  title: string;
  subtitle: string;
  amountLabel: string;
  raw: any;
}

function normalizeBookingStatus(status?: string | null): BookingStatus {
  const s = String(status || "").toLowerCase();
  if (s === "confirmed" || s === "contacted" || s === "accepted" || s === "paid") return "Confirmed";
  if (s === "completed") return "Completed";
  if (s === "cancelled" || s === "rejected" || s === "refunded") return "Cancelled";
  return "Pending";
}

/**
 * Instagram-style profile for the signed-in customer:
 * KINGS grid + Followers / Likes / Following counts, with all account/property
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

  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<BookingCategory>("all");
  const [statusFilter, setStatusFilter] = useState<BookingStatus>("All");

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
    (async () => {
      try {
        const [bRes, sRes] = await Promise.allSettled([BookingApi.list(), StyleApi.myServiceRequests()]);
        const rows: BookingRow[] = [];
        if (bRes.status === "fulfilled" && Array.isArray(bRes.value?.bookings)) {
          for (const b of bRes.value.bookings as Booking[]) {
            rows.push({
              id: String(b._id || b.id),
              category: b.stayId ? "stays" : "rentals",
              status: normalizeBookingStatus(b.bookingStatus || b.paymentStatus),
              title: b.propertyTitle || "Booking",
              subtitle: `${formatDatePretty(b.bookingDate || b.checkIn)}${b.slotLabel ? ` · ${b.slotLabel}` : ""}`,
              amountLabel: formatAmount(b.amount),
              raw: b,
            });
          }
        }
        if (sRes.status === "fulfilled") {
          const reqs = sRes.value?.requests || sRes.value?.serviceRequests || [];
          for (const r of (Array.isArray(reqs) ? reqs : []) as any[]) {
            if (!r || typeof r !== "object") continue;
            rows.push({
              id: String(r._id || r.id),
              category: "style",
              status: normalizeBookingStatus(r.status),
              title: [r.requestedService, r.professionalName].filter(Boolean).join(" · ") || "Style consultation",
              subtitle: `${formatDatePretty(r.preferredDate)}${r.category ? ` · ${r.category}` : ""}`,
              amountLabel: r.budget ? String(r.budget) : "",
              raw: r,
            });
          }
        }
        if (alive) setBookings(rows);
      } catch (e: unknown) {
        if (alive) setBookingsError(e instanceof Error ? e.message : "Couldn't load bookings.");
      } finally {
        if (alive) setBookingsLoading(false);
      }
    })();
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

  const renderBookingCard = ({ item }: { item: BookingRow }) => {
    const meta = bookingStatusMeta(item.status);
    const icon = item.category === "stays" ? "bed-outline" : item.category === "style" ? "color-palette-outline" : "home-outline";
    const onPress = () => {
      if (item.category === "style") {
        Alert.alert(
          item.title,
          [
            `Professional: ${item.raw.professionalName || "—"}`,
            `Date: ${item.raw.preferredDate || "—"}`,
            `Budget: ${item.raw.budget || "—"}`,
            `Status: ${item.status}`,
          ].join("\n"),
          [{ text: "OK" }]
        );
      } else {
        nav.navigate("BookingDetail", { id: item.id });
      }
    };
    return (
      <Pressable
        onPress={onPress}
        style={[styles.bookingCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <View style={[styles.bookingIcon, { backgroundColor: colors.chipBg }]}>
          <Ionicons name={icon as never} size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[styles.bookingTitle, { color: colors.text }]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={[styles.bookingSub, { color: colors.textMuted }]} numberOfLines={1}>
            {item.subtitle}
          </Text>
          <View style={styles.bookingMetaRow}>
            {item.amountLabel ? (
              <Text style={[styles.bookingAmount, { color: colors.text }]}>{item.amountLabel}</Text>
            ) : null}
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
  const shownBookings = bookings.filter(
    (b) =>
      (categoryFilter === "all" || b.category === categoryFilter) &&
      (statusFilter === "All" || b.status === statusFilter)
  );
  const catCount = (key: BookingCategory) =>
    bookings.filter((b) => key === "all" || b.category === key).length;
  const statusCount = (s: BookingStatus) =>
    bookings.filter((b) => (categoryFilter === "all" || b.category === categoryFilter) && b.status === s).length;

  const categoryOptions: DropdownOption<BookingCategory>[] = [
    { key: "all", label: "All bookings", count: bookings.length },
    { key: "stays", label: "Hotels & Villas", count: catCount("stays") },
    { key: "rentals", label: "To-Let / PG / Apartments", count: catCount("rentals") },
    { key: "style", label: "Style & Interior Designers", count: catCount("style") },
  ];
  const statusOptions: DropdownOption<BookingStatus>[] = [
    { key: "All", label: "All status" },
    { key: "Confirmed", label: "Confirmed", count: statusCount("Confirmed") },
    { key: "Pending", label: "Pending", count: statusCount("Pending") },
    { key: "Completed", label: "Completed", count: statusCount("Completed") },
    { key: "Cancelled", label: "Cancelled", count: statusCount("Cancelled") },
  ];

  const rows: (KingsVideo | { id: string; placeholder: true } | BookingRow)[] = isBookingsTab ? shownBookings : displayGrid;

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
          keyExtractor={(item) => ("raw" in item ? item.id : "_id" in item ? String(item._id || item.id) : item.id)}
          numColumns={isBookingsTab ? 1 : 3}
          renderItem={({ item }) =>
            isBookingsTab
              ? renderBookingCard({ item: item as BookingRow })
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
                <View style={styles.statItem}>
                  <Text style={[styles.statNum, { color: colors.text }]}>{compactCount(counts.totalLikes)}</Text>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>Likes</Text>
                </View>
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
                <View style={styles.dropdownRow}>
                  <DropdownSelect
                    value={categoryFilter}
                    options={categoryOptions}
                    onChange={setCategoryFilter}
                    placeholder="Booking type"
                  />
                  <DropdownSelect
                    value={statusFilter}
                    options={statusOptions}
                    onChange={setStatusFilter}
                    placeholder="Status"
                  />
                </View>
              ) : null}
              {isBookingsTab && bookingsLoading ? (
                <StateView visible kind="loading" full={false} />
              ) : isBookingsTab && bookingsError ? (
                <StateView visible kind="error" full={false} title="Couldn't load bookings" message={bookingsError} />
              ) : isBookingsTab && shownBookings.length === 0 ? (
                <StateView
                  visible
                  kind="empty"
                  full={false}
                  title={bookings.length === 0 ? "No bookings yet" : "No bookings in this filter"}
                  message={
                    bookings.length === 0
                      ? "Your stay, rental and style bookings will appear here."
                      : "Try another booking type or status."
                  }
                  actionLabel={categoryFilter !== "all" || statusFilter !== "All" ? "Show all" : "Explore stays"}
                  onAction={() => {
                    if (categoryFilter !== "all" || statusFilter !== "All") {
                      setCategoryFilter("all");
                      setStatusFilter("All");
                    } else nav.navigate("ToLet");
                  }}
                />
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
  cell: { flex: 1, maxWidth: "33.33%", aspectRatio: 3 / 4, margin: 1, overflow: "hidden", backgroundColor: "#111" },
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
  dropdownRow: { flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingTop: 12 },
});
