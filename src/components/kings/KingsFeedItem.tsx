import React, { useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme, topInset } from "../../theme/ThemeProvider";
import { KingsVideoPlayer } from "./KingsVideoPlayer";
import { compactCount, ctaLabel } from "../../utils/kings";
import type { KingsVideo } from "../../lib/types";

interface Props {
  video: KingsVideo;
  /** Exact pager item height (container height). */
  height: number;
  /** The currently viewable item. */
  isActive: boolean;
  /** Whether the native player may be mounted (active ±1 window). */
  showPlayer: boolean;
  /** Global pause: app backgrounded or screen unfocused. */
  paused: boolean;
  /** 0 = muted, 1 = full volume (driven by the feed so it persists across reels). */
  volume: number;
  /** Current mute state of the feed. */
  muted: boolean;
  /** Toggle mute/unmute (Instagram-style speaker button). */
  onToggleMute: () => void;
  onLike: (v: KingsVideo) => void;
  onSave: (v: KingsVideo) => void;
  onFollow: (v: KingsVideo) => void;
  onComments: (v: KingsVideo) => void;
  onShare: (v: KingsVideo) => void;
  onCta: (v: KingsVideo, action: string) => void;
  onOpenCreator: (v: KingsVideo) => void;
  onHashtag: (tag: string) => void;
  onOpenListing: (v: KingsVideo) => void;
  onEnded: (v: KingsVideo) => void;
}

/**
 * One full-screen KINGS page: video + right action panel + bottom info block.
 * Overlay text is always white (it sits on video, regardless of theme mode).
 */
export function KingsFeedItem({
  video,
  height,
  isActive,
  showPlayer,
  paused,
  volume,
  muted,
  onToggleMute,
  onLike,
  onSave,
  onFollow,
  onComments,
  onShare,
  onCta,
  onOpenCreator,
  onHashtag,
  onOpenListing,
  onEnded,
}: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // Per-video pause toggled by tapping the video surface (Insta/Reels style).
  const [userPaused, setUserPaused] = useState(false);
  // Mute button flashes on every tap (and while paused), like Instagram.
  const [showMute, setShowMute] = useState(false);
  const muteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!isActive) setUserPaused(false);
  }, [isActive]);

  const flashMute = () => {
    setShowMute(true);
    if (muteTimerRef.current) clearTimeout(muteTimerRef.current);
    muteTimerRef.current = setTimeout(() => setShowMute(false), 2600);
  };

  // Hide the hint when leaving the reel / unmounting.
  useEffect(() => {
    if (isActive) return;
    setShowMute(false);
    if (muteTimerRef.current) clearTimeout(muteTimerRef.current);
  }, [isActive]);
  useEffect(
    () => () => {
      if (muteTimerRef.current) clearTimeout(muteTimerRef.current);
    },
    []
  );

  const liked = !!video.viewer?.liked;
  const saved = !!video.viewer?.saved;
  const following = !!video.viewer?.following;
  const likeCount = video.counts?.likes ?? 0;
  const commentCount = video.counts?.comments ?? 0;
  const shareCount = video.counts?.shares ?? 0;
  const saveCount = video.counts?.saves ?? 0;
  const creator = video.creator;
  const listing = video.listing || video.liveListing || null;
  const cta = video.availableCtas?.[0] || video.ctaType || null;
  const ctaText = ctaLabel(cta);
  const hashtags = video.hashtags || [];
  const location = [video.locality, video.city].filter(Boolean).join(", ");

  const actionBtn = (
    icon: string,
    label: string | undefined,
    onPress: () => void,
    active = false,
    activeColor = "#F43F5E"
  ) => (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
      accessibilityRole="button"
      accessibilityLabel={label || icon}
      hitSlop={6}
    >
      <Ionicons name={icon as never} size={30} color={active ? activeColor : "#fff"} />
      {label !== undefined ? (
        <Text style={styles.actionLabel} allowFontScaling={false}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );

  return (
    <View style={[styles.page, { height }]}>
      {/* Poster underneath so scrolling back is instant and errors degrade gracefully */}
      {video.thumbnailUrl ? (
        <Image source={{ uri: video.thumbnailUrl }} style={styles.abs} resizeMode="cover" />
      ) : (
        <View style={[styles.abs, { backgroundColor: "#000" }]} />
      )}

      {showPlayer && video.videoUrl ? (
        <KingsVideoPlayer
          uri={video.videoUrl}
          poster={video.thumbnailUrl}
          active={isActive}
          paused={paused || userPaused}
          volume={volume}
          height={height}
          onEnded={() => onEnded(video)}
        />
      ) : null}

      {/* Tap anywhere on the video to pause / resume */}
      {isActive ? (
        <Pressable
          onPress={() => {
            setUserPaused(p => !p);
            flashMute();
          }}
          style={styles.tapLayer}
          accessibilityRole="button"
          accessibilityLabel={userPaused ? "Play video" : "Pause video"}
        />
      ) : null}

      {isActive && userPaused ? (
        <View style={styles.pausedWrap} pointerEvents="none">
          <View style={styles.pausedBadge}>
            <Ionicons name="play" size={42} color="#fff" />
          </View>
        </View>
      ) : null}

      {/* Instagram-style mute/unmute — shows on tap (and while paused) */}
      {isActive && (showMute || userPaused) ? (
        <View style={[styles.muteWrap, { top: topInset(insets.top, 6) + 96 }]} pointerEvents="box-none">
          <Pressable
            onPress={() => {
              onToggleMute();
              flashMute();
            }}
            style={({ pressed }) => [styles.muteBtn, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={muted ? "Unmute video" : "Mute video"}
            hitSlop={8}
          >
            <Ionicons name={muted ? "volume-mute" : "volume-high"} size={17} color="#fff" />
          </Pressable>
        </View>
      ) : null}

      {/* Bottom-left info block */}
      <View style={[styles.info, { bottom: 20 }]} pointerEvents="box-none">
        <Pressable
          onPress={() => onOpenCreator(video)}
          style={styles.creatorRow}
          accessibilityRole="button"
          hitSlop={6}
        >
          <Text style={styles.creatorName} numberOfLines={1} allowFontScaling={false}>
            {creator?.username ? `@${creator.username}` : creator?.name || "Creator"}
          </Text>
          {creator?.verified ? (
            <Ionicons name="checkmark-badge" size={15} color={colors.primary} style={{ marginLeft: 4 }} />
          ) : null}
        </Pressable>

        {video.caption ? (
          <Text style={styles.caption} numberOfLines={3} allowFontScaling={false}>
            {video.caption}
          </Text>
        ) : null}

        {hashtags.length > 0 ? (
          <View style={styles.tagRow}>
            {hashtags.slice(0, 6).map(tag => (
              <Pressable key={tag} onPress={() => onHashtag(tag)} hitSlop={6} accessibilityRole="button">
                <Text style={styles.tag} allowFontScaling={false}>
                  #{tag}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {location ? (
          <View style={styles.locRow}>
            <Ionicons name="location-sharp" size={12} color="rgba(255,255,255,0.9)" />
            <Text style={styles.loc} numberOfLines={1} allowFontScaling={false}>
              {location}
            </Text>
          </View>
        ) : null}

        {listing ? (
          <Pressable
            onPress={() => onOpenListing(video)}
            style={[styles.listing, { backgroundColor: "rgba(255,255,255,0.14)" }]}
            accessibilityRole="button"
            hitSlop={6}
          >
            {listing.image ? (
              <Image source={{ uri: listing.image }} style={styles.listingImg} resizeMode="cover" />
            ) : (
              <View style={[styles.listingImg, styles.listingFallback]}>
                <Ionicons name="business-outline" size={16} color="rgba(255,255,255,0.85)" />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.listingTitle} numberOfLines={1} allowFontScaling={false}>
                {listing.title || "View listing"}
              </Text>
              {listing.priceLabel || listing.price ? (
                <Text style={styles.listingPrice} numberOfLines={1} allowFontScaling={false}>
                  {listing.priceLabel || `₹${listing.price}`}
                </Text>
              ) : null}
            </View>
            <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.9)" />
          </Pressable>
        ) : null}

        {cta && ctaText ? (
          <Pressable
            onPress={() => onCta(video, cta as string)}
            style={({ pressed }) => [
              styles.cta,
              { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
            ]}
            accessibilityRole="button"
            hitSlop={6}
          >
            <Text style={styles.ctaText} allowFontScaling={false}>
              {ctaText}
            </Text>
            <Ionicons name="arrow-forward" size={15} color="#fff" />
          </Pressable>
        ) : null}
      </View>

      {/* Right action panel */}
      <View style={styles.panel} pointerEvents="box-none">
        <View style={styles.avatarWrap}>
          <Pressable
            onPress={() => onOpenCreator(video)}
            style={styles.avatarBtn}
            accessibilityRole="button"
            accessibilityLabel={`Open ${creator?.name || "creator"} profile`}
            hitSlop={6}
          >
            {creator?.avatar ? (
              <Image source={{ uri: creator.avatar }} style={styles.avatar} resizeMode="cover" />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Ionicons name="person" size={22} color="#fff" />
              </View>
            )}
          </Pressable>
          {!following ? (
            <Pressable
              onPress={() => onFollow(video)}
              style={[styles.followBadge, { backgroundColor: colors.primary }]}
              accessibilityRole="button"
              accessibilityLabel="Follow creator"
              hitSlop={6}
            >
              <Ionicons name="add" size={14} color="#fff" />
            </Pressable>
          ) : (
            <View style={[styles.followBadge, styles.followingBadge]}>
              <Ionicons name="checkmark" size={13} color="#fff" />
            </View>
          )}
        </View>

        {actionBtn(
          liked ? "heart" : "heart-outline",
          compactCount(likeCount),
          () => onLike(video),
          liked
        )}
        {actionBtn("chatbubble-ellipses-outline", compactCount(commentCount), () => onComments(video))}
        {/* Instagram-style DM share (paper plane) — opens the share sheet */}
        {actionBtn(
          shareCount > 0 ? "paper-plane" : "paper-plane-outline",
          compactCount(shareCount),
          () => onShare(video)
        )}
        {actionBtn(
          saved ? "bookmark" : "bookmark-outline",
          saveCount > 0 ? compactCount(saveCount) : undefined,
          () => onSave(video),
          saved,
          "#F59E0B"
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", backgroundColor: "#000", overflow: "hidden" },
  abs: { ...StyleSheet.absoluteFill },
  tapLayer: { ...StyleSheet.absoluteFill },
  pausedWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  pausedBadge: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "rgba(0,0,0,0.42)",
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: 5,
  },
  muteWrap: { position: "absolute", right: 12 },
  muteBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  info: {
    position: "absolute",
    left: 14,
    right: 84,
    gap: 8,
  },
  creatorRow: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start" },
  creatorName: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    maxWidth: 220,
  },
  caption: {
    color: "#fff",
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "500",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tag: {
    color: "#fff",
    fontSize: 13.5,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  locRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  loc: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 12.5,
    fontWeight: "600",
    flex: 1,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  listing: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    marginTop: 2,
  },
  listingImg: { width: 40, height: 40, borderRadius: 9, backgroundColor: "rgba(255,255,255,0.15)" },
  listingFallback: { alignItems: "center", justifyContent: "center" },
  listingTitle: {
    color: "#fff",
    fontSize: 13.5,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.4)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  listingPrice: { color: "#FDE68A", fontSize: 12.5, fontWeight: "800", marginTop: 2 },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    height: 42,
    borderRadius: 999,
    paddingHorizontal: 18,
    alignSelf: "flex-start",
    marginTop: 2,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  ctaText: { color: "#fff", fontSize: 14.5, fontWeight: "800" },
  panel: {
    position: "absolute",
    right: 8,
    bottom: 24,
    alignItems: "center",
    gap: 16,
  },
  avatarWrap: { alignItems: "center", marginBottom: 2 },
  avatarBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#fff",
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  avatar: { width: "100%", height: "100%" },
  avatarFallback: { alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.35)" },
  followBadge: {
    position: "absolute",
    bottom: -8,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#000",
  },
  followingBadge: { backgroundColor: "#0E9F6E" },
  action: { alignItems: "center", justifyContent: "center", gap: 3 },
  actionLabel: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
