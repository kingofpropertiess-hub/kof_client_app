import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Clipboard,
  FlatList,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "react-native-vector-icons/Ionicons";
import { topInset } from "../../theme/ThemeProvider";
import { useAuth } from "../../auth/AuthProvider";
import { useAuthGate } from "../../auth/useAuthGate";
import { KingsApi } from "../../lib/api";
import { KINGS_ENQUIRY_CTAS, KINGS_FEED_TABS, KINGS_REPORT_REASONS } from "../../utils/kings";
import { StateView } from "../../components/ui/StateView";
import { KingsFeedItem } from "../../components/kings/KingsFeedItem";
import { KingsCommentsSheet } from "../../components/kings/KingsCommentsSheet";
import { KingsEnquirySheet } from "../../components/kings/KingsEnquirySheet";
import type { KingsVideo } from "../../lib/types";

/** View time before a watch event may be reported (client-side debounce floor). */
const VIEW_MIN_WATCH_MS = 5000;
/** Never send two view events for the same video less than 30 s apart. */
const VIEW_DEBOUNCE_MS = 30000;

/**
 * KINGS — full-screen vertical video feed (TikTok/Reels style).
 * Only the active item (±1 window) keeps a native player mounted; watch time
 * is reported per video with a ≥30 s client-side debounce.
 */
export function KingsFeedScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const requireAuth = useAuthGate();
  const isFocused = useIsFocused();

  const routeFocusId: string | null = route.params?.focusVideoId
    ? String(route.params.focusVideoId)
    : null;

  const [type, setType] = useState<string>(String(route.params?.type || "foryou"));
  const [videos, setVideos] = useState<KingsVideo[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [appActive, setAppActive] = useState(AppState.currentState === "active");
  const [muted, setMuted] = useState(false);
  const [containerH, setContainerH] = useState(0);
  const [commentsFor, setCommentsFor] = useState<KingsVideo | null>(null);
  const [enquiryFor, setEnquiryFor] = useState<KingsVideo | null>(null);

  // Refs mirroring state so the stable loaders/viewability callback never go stale.
  const stateRef = useRef({ type, cursor, hasMore, loading, loadingMore });
  stateRef.current = { type, cursor, hasMore, loading, loadingMore };

  const videosRef = useRef<KingsVideo[]>([]);
  videosRef.current = videos;
  const activeRef = useRef(0);
  const listRef = useRef<FlatList<KingsVideo>>(null);
  const reqIdRef = useRef(0);

  const focusIdRef = useRef<string | null>(routeFocusId);
  const consumedFocusRef = useRef(false);
  const prevFocusRef = useRef<string | null>(routeFocusId);

  // ----- watch-time tracking (per video, debounced ≥30 s) -----
  const viewStatsRef = useRef<Record<string, { watchedMs: number; lastSentAt: number }>>({});
  const watchingSinceRef = useRef<number>(Date.now());

  const currentId = () => videosRef.current[activeRef.current]?.id || null;

  const accumulateWatch = () => {
    const now = Date.now();
    const since = watchingSinceRef.current;
    watchingSinceRef.current = now;
    const id = currentId();
    if (!id || since <= 0) return;
    const s =
      viewStatsRef.current[id] || (viewStatsRef.current[id] = { watchedMs: 0, lastSentAt: 0 });
    s.watchedMs += now - since;
  };

  const maybeSendView = (completed = false) => {
    const id = currentId();
    if (!id) return;
    const s = viewStatsRef.current[id];
    if (!s || s.watchedMs < VIEW_MIN_WATCH_MS) return;
    const now = Date.now();
    if (now - s.lastSentAt < VIEW_DEBOUNCE_MS) return;
    const watchDuration = Math.round(s.watchedMs / 1000);
    s.lastSentAt = now;
    s.watchedMs = 0;
    KingsApi.view(id, { watchDuration, completed }).catch(() => {});
  };

  // ----- feed loading -----
  const load = useCallback(async (mode: "reset" | "more") => {
    const reqId = ++reqIdRef.current;
    const st = stateRef.current;
    if (mode === "more") {
      if (st.loading || st.loadingMore || !st.hasMore || !st.cursor) return;
      setLoadingMore(true);
    } else {
      // Always allow a fresh reset (tab switch / pull-to-refresh / focus pin).
      // stateRef.current.loading starts true on first mount and must not block it.
      setLoading(true);
      setError(null);
    }
    try {
      // Opening the feed focused on a specific video (search / profile grid):
      // fetch it first and pin it to the top of the first page.
      let pinned: KingsVideo[] = [];
      if (mode === "reset" && !consumedFocusRef.current && focusIdRef.current) {
        consumedFocusRef.current = true;
        try {
          const detail = await KingsApi.get(focusIdRef.current);
          if (detail?.video?.id) pinned = [detail.video];
        } catch {
          // The video may be gone — fall through to the regular page.
        }
      }
      const res = await KingsApi.feed({ type: st.type, cursor: mode === "more" ? st.cursor : null });
      const page = Array.isArray(res?.videos) ? res.videos : [];
      if (reqId !== reqIdRef.current) return; // a newer tab switch won
      if (mode === "more") {
        setVideos(prev => [...prev, ...page.filter(v => !prev.some(p => p.id === v.id))]);
      } else {
        const seen = new Set(pinned.map(v => v.id));
        setVideos([...pinned, ...page.filter(v => !seen.has(v.id))]);
        activeRef.current = 0;
        setActiveIndex(0);
        watchingSinceRef.current = Date.now();
        try {
          listRef.current?.scrollToOffset({ offset: 0, animated: false });
        } catch {
          // List not rendered yet — it starts at the top anyway.
        }
      }
      setCursor(res?.nextCursor ?? null);
      setHasMore(!!res?.hasMore && !!res?.nextCursor);
    } catch (e) {
      if (reqId !== reqIdRef.current) return;
      if (mode === "reset") setError(e instanceof Error ? e.message : "Couldn't load KINGS videos.");
    } finally {
      if (reqId !== reqIdRef.current) return;
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, []);

  // Reset + reload whenever the feed tab changes.
  useEffect(() => {
    setVideos([]);
    setCursor(null);
    setHasMore(true);
    setError(null);
    activeRef.current = 0;
    setActiveIndex(0);
    void load("reset");
  }, [type, load]);

  // A new focusVideoId arriving while the feed is mounted (navigating from
  // search / a profile grid again) → re-pin and reload.
  useEffect(() => {
    if (routeFocusId === prevFocusRef.current) return;
    prevFocusRef.current = routeFocusId;
    if (!routeFocusId) return;
    focusIdRef.current = routeFocusId;
    consumedFocusRef.current = false;
    const nextType = String(route.params?.type || "foryou");
    if (nextType !== stateRef.current.type) {
      setType(nextType);
      return;
    }
    setVideos([]);
    setCursor(null);
    setHasMore(true);
    activeRef.current = 0;
    setActiveIndex(0);
    void load("reset");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeFocusId]);

  // Consume the focus param so a later re-navigation with the same id works.
  useEffect(() => {
    if (consumedFocusRef.current && routeFocusId) {
      navigation.setParams({ focusVideoId: undefined } as never);
      prevFocusRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consumedFocusRef.current, videos.length]);

  // Pause when the app goes to the background; don't count background time.
  useEffect(() => {
    const sub = AppState.addEventListener("change", st => {
      const active = st === "active";
      if (!active) {
        accumulateWatch();
        maybeSendView(false);
      }
      watchingSinceRef.current = Date.now();
      setAppActive(active);
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Flush watch time on unmount.
  useEffect(
    () => () => {
      accumulateWatch();
      maybeSendView(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // ----- viewability: only the active item plays -----
  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 60,
    minimumViewTime: 250,
  }).current;

  const onViewableItemsChanged = useRef((info: { viewableItems: { item?: any; index?: number | null; isViewable?: boolean }[] }) => {
    const item = info.viewableItems.find(v => v.isViewable && typeof v.index === "number");
    if (!item || typeof item.index !== "number" || item.index === activeRef.current) return;
    // Close out watch time for the video we're leaving, then switch.
    accumulateWatch();
    maybeSendView(false);
    activeRef.current = item.index;
    watchingSinceRef.current = Date.now();
    setActiveIndex(item.index);
  }).current;

  // ----- interaction handlers -----
  const patchVideo = (id: string, patch: Partial<KingsVideo>) =>
    setVideos(prev => prev.map(v => (v.id === id ? { ...v, ...patch } : v)));

  const onLike = async (v: KingsVideo) => {
    if (!requireAuth("Sign in to like KINGS videos.")) return;
    const liked = !v.viewer?.liked;
    const likes = (v.counts?.likes || 0) + (liked ? 1 : -1);
    patchVideo(v.id, { viewer: { ...v.viewer, liked }, counts: { ...v.counts, likes } });
    try {
      const res = liked ? await KingsApi.like(v.id) : await KingsApi.unlike(v.id);
      patchVideo(v.id, {
        viewer: { ...v.viewer, liked: res.liked },
        counts: { ...v.counts, likes: res.likes },
      });
    } catch (e) {
      patchVideo(v.id, {
        viewer: { ...v.viewer, liked: !liked },
        counts: { ...v.counts, likes: v.counts?.likes || 0 },
      });
      Alert.alert("Couldn't like", e instanceof Error ? e.message : "Please try again.");
    }
  };

  const onSave = async (v: KingsVideo) => {
    if (!requireAuth("Sign in to save KINGS videos.")) return;
    const saved = !v.viewer?.saved;
    const saves = (v.counts?.saves || 0) + (saved ? 1 : -1);
    patchVideo(v.id, { viewer: { ...v.viewer, saved }, counts: { ...v.counts, saves } });
    try {
      const res = saved ? await KingsApi.save(v.id) : await KingsApi.unsave(v.id);
      patchVideo(v.id, {
        viewer: { ...v.viewer, saved: res.saved },
        counts: { ...v.counts, saves: res.saves },
      });
    } catch (e) {
      patchVideo(v.id, {
        viewer: { ...v.viewer, saved: !saved },
        counts: { ...v.counts, saves: v.counts?.saves || 0 },
      });
      Alert.alert("Couldn't save", e instanceof Error ? e.message : "Please try again.");
    }
  };

  const onFollow = async (v: KingsVideo) => {
    if (!requireAuth("Sign in to follow creators.")) return;
    const following = !v.viewer?.following;
    setVideos(prev =>
      prev.map(x =>
        x.creator?.id === v.creator?.id
          ? { ...x, viewer: { ...x.viewer, following } }
          : x
      )
    );
    try {
      const res = following ? await KingsApi.follow(v.creator.id) : await KingsApi.unfollow(v.creator.id);
      setVideos(prev =>
        prev.map(x =>
          x.creator?.id === v.creator?.id
            ? { ...x, viewer: { ...x.viewer, following: res.following } }
            : x
        )
      );
    } catch (e) {
      setVideos(prev =>
        prev.map(x =>
          x.creator?.id === v.creator?.id
            ? { ...x, viewer: { ...x.viewer, following: !following } }
            : x
        )
      );
      Alert.alert("Couldn't follow", e instanceof Error ? e.message : "Please try again.");
    }
  };

  const onShare = async (v: KingsVideo) => {
    try {
      const res = await KingsApi.share(v.id, "native");
      await Share.share({
        message: res.link,
        title: v.caption || "KINGS on King of Properties",
      });
    } catch (e) {
      Alert.alert("Couldn't share", e instanceof Error ? e.message : "Please try again.");
    }
  };

  const sendToChat = async (v: KingsVideo) => {
    if (!requireAuth("Sign in to share KINGS in chat.")) return;
    if (!v.creator?.id) return;
    if (user && (String(user._id) === String(v.creator.id) || String(user.id) === String(v.creator.id))) {
      Alert.alert("That's your video", "You can't share a KINGS with yourself.");
      return;
    }
    try {
      const conv = await KingsApi.createConversation(v.creator.id, v.creator.role);
      const conversationId = conv.id || conv.conversation?.id;
      await KingsApi.sendMessage(conversationId, { messageType: "video", sharedVideoId: v.id });
      navigation.navigate("KingsChat", {
        conversationId,
        peer: {
          id: v.creator.id,
          name: v.creator.name,
          avatar: v.creator.avatar,
          role: v.creator.role,
        },
      } as never);
    } catch (e) {
      Alert.alert("Couldn't send", e instanceof Error ? e.message : "Please try again.");
    }
  };

  const reportVideo = (v: KingsVideo) => {
    if (!requireAuth("Sign in to report this video.")) return;
    Alert.alert(
      "Report video",
      "Why are you reporting this?",
      [
        ...KINGS_REPORT_REASONS.map(reason => ({
          text: reason,
          onPress: () => {
            KingsApi.report(v.id, { reason })
              .then(() => Alert.alert("Thanks", "Our team will review this video."))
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

  const onMore = (v: KingsVideo) => {
    const ownVideo = !!v.isOwner;
    const buttons: {
      text: string;
      style?: "cancel" | "destructive" | "default";
      onPress?: () => void;
    }[] = [];
    if (!ownVideo) {
      buttons.push({ text: "Send in chat", onPress: () => void sendToChat(v) });
    }
    buttons.push({
      text: "Copy link",
      onPress: () => {
        KingsApi.share(v.id, "copy")
          .then(res => {
            Clipboard.setString(res.link);
            Alert.alert("Link copied", "Paste it anywhere to share this KINGS.");
          })
          .catch(err =>
            Alert.alert("Couldn't copy", err instanceof Error ? err.message : "Please try again.")
          );
      },
    });
    if (!ownVideo) {
      buttons.push({ text: "View profile", onPress: () => openCreator(v) });
      buttons.push({ text: "Report", style: "destructive", onPress: () => reportVideo(v) });
      buttons.push({
        text: "Block creator",
        style: "destructive",
        onPress: () =>
          Alert.alert(
            `Block ${v.creator?.name || "creator"}?`,
            "You won't see their KINGS and they can't message you. Blocking removes any follows between you.",
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Block",
                style: "destructive",
                onPress: () => {
                  KingsApi.block(v.creator.id)
                    .then(() =>
                      setVideos(prev => prev.filter(x => x.creator?.id !== v.creator.id))
                    )
                    .catch(err =>
                      Alert.alert(
                        "Couldn't block",
                        err instanceof Error ? err.message : "Please try again."
                      )
                    );
                },
              },
            ]
          ),
      });
    }
    buttons.push({ text: "Cancel", style: "cancel" });
    Alert.alert("KINGS", undefined, buttons, { cancelable: true });
  };

  const openCreator = (v: KingsVideo) => {
    if (!v.creator?.id) return;
    navigation.navigate("KingsProfile", { id: String(v.creator.id) } as never);
  };

  const openHashtag = (tag: string) => {
    navigation.navigate("KingsSearch", { hashtag: tag } as never);
  };

  const openListing = (v: KingsVideo) => {
    const listing = v.listing || v.liveListing;
    if (!listing) return;
    if (listing.type === "Stay") {
      navigation.navigate("StayDetail", { id: String(listing.id) } as never);
    } else if (listing.type === "StyleExpert") {
      navigation.navigate("ExpertDetail", { id: String(listing.id) } as never);
    } else {
      navigation.navigate("PropertyDetail", { id: String(listing.id) } as never);
    }
  };

  const openCta = async (v: KingsVideo, action: string) => {
    // Partner analytics first — the backend expects cta-click before navigating.
    try {
      await KingsApi.ctaClick(v.id, action);
    } catch {
      // Analytics must never block the user.
    }

    const listing = v.listing || v.liveListing || null;

    // Enquiry CTAs (sale / rental / PG) → in-app enquiry sheet.
    if (KINGS_ENQUIRY_CTAS.includes(action)) {
      if (!requireAuth("Sign in to send your enquiry.")) return;
      setEnquiryFor(v);
      return;
    }

    // Booking CTAs (hotels & villas) → validate the listing, then reuse StayDetail.
    if (action === "book_now" || action === "check_availability") {
      if (!listing) {
        Alert.alert("Not bookable", "This video isn't linked to a bookable stay.");
        return;
      }
      try {
        await KingsApi.bookingInfo(v.id);
      } catch (e) {
        Alert.alert(
          "Can't book right now",
          e instanceof Error ? e.message : "This listing isn't available for booking."
        );
        return;
      }
      navigation.navigate("StayDetail", {
        id: String(listing.id),
        kingsVideoId: v.id,
      } as never);
      return;
    }

    // Style CTAs → the designer's existing expert profile.
    if (
      action === "view_portfolio" ||
      action === "contact_designer" ||
      action === "request_consultation"
    ) {
      if (listing && listing.type === "StyleExpert") {
        navigation.navigate("ExpertDetail", { id: String(listing.id) } as never);
      } else {
        // No linked expert — fall back to the enquiry sheet.
        if (!requireAuth("Sign in to send your enquiry.")) return;
        setEnquiryFor(v);
      }
      return;
    }

    // view_details / view_property → the existing detail screens.
    if (action === "view_details" || action === "view_property") {
      openListing(v);
      return;
    }

    // Unknown action with a linked listing → open it; otherwise the enquiry sheet.
    if (listing) {
      openListing(v);
    } else if (requireAuth("Sign in to send your enquiry.")) {
      setEnquiryFor(v);
    }
  };

  const onEnded = (v: KingsVideo) => {
    const s = viewStatsRef.current[v.id];
    if (!s || s.watchedMs < VIEW_MIN_WATCH_MS) return;
    const now = Date.now();
    if (now - s.lastSentAt < VIEW_DEBOUNCE_MS) return;
    const watchDuration = Math.round(s.watchedMs / 1000);
    s.lastSentAt = now;
    s.watchedMs = 0;
    KingsApi.view(v.id, { watchDuration, completed: true }).catch(() => {});
  };

  const selectType = (next: string) => {
    if (next === stateRef.current.type) return;
    focusIdRef.current = null;
    consumedFocusRef.current = true;
    setType(next);
  };

  const openSearch = () => navigation.navigate("KingsSearch" as never);
  const openUpload = () => {
    if (!requireAuth("Sign in to upload a KINGS video.")) return;
    navigation.navigate("KingsUpload" as never);
  };

  const onEndReached = useCallback(() => {
    if (!stateRef.current.loading && !stateRef.current.loadingMore && stateRef.current.hasMore) {
      void load("more");
    }
  }, [load]);

  const renderItem = ({ item, index }: { item: KingsVideo; index: number }) => (
    <KingsFeedItem
      video={item}
      height={containerH}
      isActive={index === activeIndex}
      showPlayer={Math.abs(index - activeIndex) <= 1}
      paused={!appActive || !isFocused}
      volume={muted ? 0 : 1}
      onLike={onLike}
      onSave={onSave}
      onFollow={onFollow}
      onComments={v => setCommentsFor(v)}
      onShare={onShare}
      onMore={onMore}
      onCta={openCta}
      onOpenCreator={openCreator}
      onHashtag={openHashtag}
      onOpenListing={openListing}
      onEnded={onEnded}
    />
  );

  const showSkeleton = loading && videos.length === 0;
  const showError = !!error && videos.length === 0 && !loading;
  const showEmpty = !loading && !error && videos.length === 0;

  return (
    <View
      style={[styles.root, { backgroundColor: "#000" }]}
      onLayout={e => setContainerH(Math.round(e.nativeEvent.layout.height))}
    >
      {containerH > 0 ? (
        <FlatList
          ref={listRef}
          data={videos}
          keyExtractor={v => v.id}
          renderItem={renderItem}
          pagingEnabled
          snapToInterval={containerH}
          decelerationRate="fast"
          disableIntervalMomentum
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.6}
          getItemLayout={(_, index) => ({ length: containerH, offset: containerH * index, index })}
          windowSize={3}
          maxToRenderPerBatch={2}
          initialNumToRender={2}
          removeClippedSubviews
          onRefresh={() => {
            setRefreshing(true);
            void load("reset");
          }}
          refreshing={refreshing}
        />
      ) : null}

      {/* Top overlay: brand + feed tabs (floats over the video) */}
      <View style={styles.topOverlay} pointerEvents="box-none">
        <View style={[styles.topRow, { paddingTop: topInset(insets.top, 6) }]}>
          <Text style={styles.brand} allowFontScaling={false}>
            KINGS
          </Text>
          <View style={{ flex: 1 }} />
          <Pressable
            onPress={() => setMuted(m => !m)}
            style={styles.topBtn}
            hitSlop={8}
            accessibilityLabel={muted ? "Unmute videos" : "Mute videos"}
          >
            <Ionicons name={muted ? "volume-mute" : "volume-high"} size={21} color="#fff" />
          </Pressable>
          <Pressable
            onPress={openSearch}
            style={styles.topBtn}
            hitSlop={8}
            accessibilityLabel="Search KINGS"
          >
            <Ionicons name="search" size={22} color="#fff" />
          </Pressable>
          <Pressable
            onPress={openUpload}
            style={styles.topBtn}
            hitSlop={8}
            accessibilityLabel="Create a KINGS"
          >
            <Ionicons name="add-circle-outline" size={24} color="#fff" />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {KINGS_FEED_TABS.map(tab => {
            const active = tab.type === type;
            return (
              <Pressable
                key={tab.type}
                onPress={() => selectType(tab.type)}
                style={styles.tabItem}
                hitSlop={8}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[styles.tabLabel, active && styles.tabLabelActive]}
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  {tab.label}
                </Text>
                {active ? <View style={styles.tabBar} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Loading / error / empty overlays */}
      {showSkeleton ? (
        <View style={styles.stateOverlay}>
          <StateView visible kind="loading" />
        </View>
      ) : null}
      {showError ? (
        <View style={styles.stateOverlay}>
          <StateView
            visible
            kind="error"
            title="Couldn't load KINGS"
            message={error || undefined}
            onRetry={() => void load("reset")}
          />
        </View>
      ) : null}
      {showEmpty ? (
        <View style={styles.stateOverlay}>
          <StateView
            visible
            kind="empty"
            title={type === "following" ? "No KINGS from creators you follow" : "No videos here yet"}
            message={
              type === "following"
                ? "Follow creators from the For You feed and their videos will show up here."
                : "When creators post videos in this category, they'll appear here."
            }
            actionLabel={type === "following" ? "Discover creators" : "Create a KINGS"}
            onAction={() => (type === "following" ? selectType("foryou") : openUpload())}
          />
        </View>
      ) : null}

      {loadingMore ? (
        <View style={styles.moreSpinner} pointerEvents="none">
          <ActivityIndicator size="small" color="rgba(255,255,255,0.9)" />
        </View>
      ) : null}

      {/* Comments + enquiry sheets */}
      <KingsCommentsSheet
        videoId={commentsFor?.id || ""}
        visible={!!commentsFor}
        total={commentsFor?.counts?.comments || 0}
        onClose={() => setCommentsFor(null)}
        onCountChange={n =>
          commentsFor && patchVideo(commentsFor.id, { counts: { ...commentsFor.counts, comments: n } })
        }
      />
      <KingsEnquirySheet
        videoId={enquiryFor?.id || ""}
        visible={!!enquiryFor}
        onClose={() => setEnquiryFor(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: "hidden" },
  topOverlay: { position: "absolute", top: 0, left: 0, right: 0 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingBottom: 8,
    gap: 6,
  },
  brand: {
    color: "#fff",
    fontSize: 21,
    fontWeight: "900",
    letterSpacing: 1.5,
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  topBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  tabsRow: { paddingHorizontal: 12, gap: 18, paddingBottom: 6 },
  tabItem: { alignItems: "center", gap: 4, paddingVertical: 4 },
  tabLabel: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 14.5,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.4)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  tabLabelActive: { color: "#fff", fontSize: 15.5, fontWeight: "900" },
  tabBar: {
    width: 20,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#fff",
  },
  stateOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#0B0D12",
    zIndex: 5,
  },
  moreSpinner: {
    position: "absolute",
    bottom: 24,
    alignSelf: "center",
    zIndex: 4,
  },
});
