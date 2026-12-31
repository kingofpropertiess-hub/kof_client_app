import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Clipboard,
  Dimensions,
  FlatList,
  Linking,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { useAuth } from "../../auth/AuthProvider";
import { useAuthGate } from "../../auth/useAuthGate";
import { KingsApi } from "../../lib/api";
import { KINGS_REPORT_REASONS } from "../../utils/kings";
import { ModalSheet } from "../ui/ModalSheet";
import { SmartImage } from "../ui/SmartImage";
import type { KingsVideo } from "../../lib/types";

interface Props {
  /** Video being shared; `null` keeps the sheet closed. */
  video: KingsVideo | null;
  visible: boolean;
  onClose: () => void;
  /** Fired after the video is sent to a friend's DM (bumps the share count). */
  onSent?: (v: KingsVideo) => void;
  /** Fired after the creator is blocked so the feed can drop their videos. */
  onBlockCreator?: (v: KingsVideo) => void;
}

/** One row in the friend picker (a chat peer or someone you follow). */
interface ShareTarget {
  key: string;
  id: string;
  role?: string;
  name: string;
  avatar?: string | null;
  /** Existing conversation, when the friend has already been chatted with. */
  conversationId?: string;
}

const SHEET_H = Math.round(Dimensions.get("window").height * 0.62);

const firstName = (name: string) => (name || "").trim().split(/\s+/)[0] || "Friend";

/**
 * Instagram-style share bottom sheet:
 * horizontal friend picker → send to their DM, then WhatsApp / Telegram /
 * More apps / Copy link, plus report & block (moved here from the old 3-dot menu).
 */
export function KingsShareSheet({ video, visible, onClose, onSent, onBlockCreator }: Props) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const requireAuth = useAuthGate();

  const [targets, setTargets] = useState<ShareTarget[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const videoId = video?.id || null;

  // Fresh state every time the sheet opens.
  useEffect(() => {
    if (!visible || !videoId) return;
    let cancelled = false;
    setTargets([]);
    setSentIds({});
    setQuery("");
    setLink(null);
    setCopied(false);
    setError(null);
    setLoading(true);

    (async () => {
      try {
        const myId = String(user?._id || user?.id || "");
        // Friends = people you already chat with + people you follow.
        const [convRes, followRes] = await Promise.all([
          user ? KingsApi.conversations(null).catch(() => null) : Promise.resolve(null),
          myId ? KingsApi.following(myId, null).catch(() => null) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        const list: ShareTarget[] = [];
        const seen = new Set<string>();
        const push = (t: ShareTarget) => {
          const id = String(t.id || "");
          if (!id || id === myId || seen.has(id)) return;
          // Partners (vendors) are not share targets — customers only chat with customers.
          if (t.role === "vendor") return;
          seen.add(id);
          list.push({ ...t, id });
        };
        (convRes?.conversations || []).forEach(c =>
          push({
            key: `c${c.peer.id}`,
            id: String(c.peer.id),
            role: c.peer.role,
            name: c.peer.name,
            avatar: c.peer.avatar,
            conversationId: c.id,
          })
        );
        (followRes?.people || []).forEach(p => {
          if (p.isSelf) return;
          push({ key: `f${p.id}`, id: String(p.id), role: p.role, name: p.name, avatar: p.avatar });
        });
        setTargets(list);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Couldn't load friends.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    // One share event per open also returns the canonical link for the app targets.
    KingsApi.share(videoId, "native")
      .then(res => {
        if (!cancelled) setLink(res.link);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, videoId]);

  const visibleTargets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return targets;
    return targets.filter(t => t.name.toLowerCase().includes(q));
  }, [targets, query]);

  // ----- share to a friend's DM -----
  const sendTo = async (t: ShareTarget) => {
    if (!video) return;
    if (t.role === "vendor") {
      Alert.alert("Can't send", "You can't share KINGS with business accounts.");
      return;
    }
    if (!requireAuth("Sign in to share KINGS with friends.")) return;
    if (sendingId || sentIds[t.id]) return;
    setSendingId(t.id);
    try {
      let conversationId = t.conversationId;
      if (!conversationId) {
        const conv = await KingsApi.createConversation(t.id, t.role);
        conversationId = conv.id || conv.conversation?.id;
      }
      await KingsApi.sendMessage(conversationId, { messageType: "video", sharedVideoId: video.id });
      setSentIds(prev => ({ ...prev, [t.id]: true }));
      onSent?.(video);
    } catch (e) {
      Alert.alert("Couldn't send", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setSendingId(null);
    }
  };

  // ----- external targets -----
  const shareText = () =>
    `${video?.caption ? `${video.caption}\n\n` : ""}${link || ""}`.trim();

  const nativeShare = async () => {
    if (!link) return;
    try {
      await Share.share({
        message: shareText(),
        title: video?.caption || "KINGS on King of Properties",
      });
    } catch {
      // User dismissed the system sheet — nothing to do.
    }
  };

  const openWhatsApp = async () => {
    if (!link) return;
    try {
      await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(shareText())}`);
    } catch {
      await nativeShare();
    }
  };

  const openTelegram = async () => {
    if (!link) return;
    try {
      await Linking.openURL(
        `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(
          video?.caption || "KINGS on King of Properties"
        )}`
      );
    } catch {
      await nativeShare();
    }
  };

  const copyLink = async () => {
    if (!video) return;
    try {
      const url = link || (await KingsApi.share(video.id, "copy")).link;
      Clipboard.setString(url);
      setLink(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch (e) {
      Alert.alert("Couldn't copy", e instanceof Error ? e.message : "Please try again.");
    }
  };

  // ----- report / block (kept reachable after the 3-dot menu was removed) -----
  const reportVideo = () => {
    if (!video) return;
    if (!requireAuth("Sign in to report this video.")) return;
    Alert.alert(
      "Report video",
      "Why are you reporting this?",
      [
        ...KINGS_REPORT_REASONS.map(reason => ({
          text: reason,
          onPress: () => {
            KingsApi.report(video.id, { reason })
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

  const blockCreator = () => {
    if (!video?.creator?.id) return;
    if (!requireAuth("Sign in to block creators.")) return;
    const name = video.creator.name || "creator";
    Alert.alert(`Block ${name}?`, "You won't see their KINGS and they can't message you.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Block",
        style: "destructive",
        onPress: () => {
          KingsApi.block(video.creator.id)
            .then(() => {
              onBlockCreator?.(video);
              onClose();
            })
            .catch(err =>
              Alert.alert("Couldn't block", err instanceof Error ? err.message : "Please try again.")
            );
        },
      },
    ]);
  };

  const renderTarget = ({ item }: { item: ShareTarget }) => {
    const sent = !!sentIds[item.id];
    const sending = sendingId === item.id;
    return (
      <Pressable
        onPress={() => void sendTo(item)}
        style={({ pressed }) => [styles.target, pressed && { opacity: 0.65 }]}
        accessibilityRole="button"
        accessibilityLabel={`Send to ${item.name}`}
        disabled={sent}
      >
        <View>
          <SmartImage uri={item.avatar} label="" style={styles.targetAvatar} />
          {sending ? (
            <View style={[styles.targetBadge, { backgroundColor: colors.primary }]}>
              <ActivityIndicator size="small" color="#fff" />
            </View>
          ) : sent ? (
            <View style={[styles.targetBadge, styles.sentBadge]}>
              <Ionicons name="checkmark" size={14} color="#fff" />
            </View>
          ) : null}
        </View>
        <Text style={[styles.targetName, { color: colors.text }]} numberOfLines={1} allowFontScaling={false}>
          {firstName(item.name)}
        </Text>
        <View style={[styles.sendPill, sent && styles.sendPillDone]}>
          <Text style={styles.sendPillText} allowFontScaling={false}>
            {sent ? "Sent" : "Send"}
          </Text>
        </View>
      </Pressable>
    );
  };

  const appBtn = (
    icon: string,
    label: string,
    color: string,
    onPress: () => void,
    disabled = false,
    active = false
  ) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.appBtn, pressed && { opacity: 0.6 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[styles.appIcon, { backgroundColor: active ? color : colors.chipBg, opacity: disabled ? 0.4 : 1 }]}>
        <Ionicons name={icon as never} size={24} color={active ? "#fff" : color} />
      </View>
      <Text style={[styles.appLabel, { color: colors.textMuted }]} numberOfLines={1} allowFontScaling={false}>
        {label}
      </Text>
    </Pressable>
  );

  const isOwner = !!video?.isOwner;

  return (
    <ModalSheet visible={visible} onClose={onClose} height={SHEET_H}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Share</Text>
        <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close share" style={styles.headerBtn}>
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
      </View>

      {/* Search friends */}
      <View style={[styles.search, { backgroundColor: colors.chipBg }]}>
        <Ionicons name="search" size={16} color={colors.textMuted} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search friends"
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
        {query.length > 0 ? (
          <Pressable onPress={() => setQuery("")} hitSlop={8} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {/* Friend picker */}
      <View style={styles.pickerWrap}>
        {loading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : error ? (
          <View style={styles.stateBox}>
            <Text style={[styles.stateText, { color: colors.textMuted }]}>{error}</Text>
          </View>
        ) : !user ? (
          <View style={styles.stateBox}>
            <Text style={[styles.stateText, { color: colors.textMuted }]}>
              Sign in to send this KINGS to your friends.
            </Text>
            <Pressable
              onPress={() => requireAuth("Sign in to share KINGS with friends.")}
              style={[styles.signInBtn, { backgroundColor: colors.primary }]}
              accessibilityRole="button"
            >
              <Text style={styles.signInText}>Sign in</Text>
            </Pressable>
          </View>
        ) : targets.length === 0 ? (
          <View style={styles.stateBox}>
            <Text style={[styles.stateText, { color: colors.textMuted }]}>
              No friends yet. Follow people and start chatting to share KINGS with them.
            </Text>
          </View>
        ) : visibleTargets.length === 0 ? (
          <View style={styles.stateBox}>
            <Text style={[styles.stateText, { color: colors.textMuted }]}>
              No friend matches “{query.trim()}”.
            </Text>
          </View>
        ) : (
          <FlatList
            data={visibleTargets}
            keyExtractor={t => t.key}
            renderItem={renderTarget}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pickerContent}
            keyboardShouldPersistTaps="handled"
          />
        )}
      </View>

      <View style={[styles.divider, { borderTopColor: colors.border }]} />

      {/* WhatsApp / Telegram / More apps / Copy link */}
      <View style={styles.appsRow}>
        {appBtn("logo-whatsapp", "WhatsApp", "#25D366", () => void openWhatsApp(), !link)}
        {appBtn("logo-telegram", "Telegram", "#229ED9", () => void openTelegram(), !link)}
        {appBtn("ellipsis-horizontal", "More apps", colors.text, () => void nativeShare(), !link)}
        {appBtn(
          copied ? "checkmark" : "link",
          copied ? "Copied" : "Copy link",
          copied ? "#0E9F6E" : colors.text,
          () => void copyLink(),
          !video,
          copied
        )}
      </View>

      {/* Report / Block — previously in the removed 3-dot menu */}
      {!isOwner ? (
        <View style={styles.footerRow}>
          <Pressable onPress={reportVideo} hitSlop={8} accessibilityRole="button" style={styles.footerBtn}>
            <Ionicons name="flag-outline" size={14} color={colors.textMuted} />
            <Text style={[styles.footerText, { color: colors.textMuted }]}>Report</Text>
          </Pressable>
          <Pressable onPress={blockCreator} hitSlop={8} accessibilityRole="button" style={styles.footerBtn}>
            <Ionicons name="ban-outline" size={14} color={colors.textMuted} />
            <Text style={[styles.footerText, { color: colors.textMuted }]}>Block</Text>
          </Pressable>
        </View>
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.25)",
  },
  title: { flex: 1, fontSize: 16, fontWeight: "800" },
  headerBtn: { paddingHorizontal: 6, paddingVertical: 4 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    marginTop: 12,
  },
  searchInput: { flex: 1, fontSize: 14.5, paddingVertical: 0 },
  pickerWrap: { minHeight: 148, marginTop: 14 },
  pickerContent: { gap: 14, paddingRight: 4 },
  stateBox: { alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 26, paddingHorizontal: 12 },
  stateText: { fontSize: 13, fontWeight: "600", textAlign: "center", lineHeight: 18 },
  signInBtn: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 9 },
  signInText: { color: "#fff", fontSize: 13.5, fontWeight: "800" },
  target: { alignItems: "center", width: 68, gap: 6 },
  targetAvatar: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 2,
    borderColor: "rgba(128,128,128,0.35)",
  },
  targetBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  sentBadge: { backgroundColor: "#0E9F6E" },
  targetName: { fontSize: 12, fontWeight: "700", maxWidth: 68, textAlign: "center" },
  sendPill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
    backgroundColor: "#3B82F6",
  },
  sendPillDone: { backgroundColor: "#0E9F6E" },
  sendPillText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  divider: { marginTop: 16, paddingTop: 14 },
  appsRow: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 },
  appBtn: { alignItems: "center", width: 74, gap: 7 },
  appIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  appLabel: { fontSize: 11.5, fontWeight: "600" },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 28,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(128,128,128,0.25)",
  },
  footerBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 2 },
  footerText: { fontSize: 13, fontWeight: "700" },
});
