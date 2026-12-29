import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { useAuthGate } from "../../auth/useAuthGate";
import { KingsApi } from "../../lib/api";
import { KINGS_REPORT_REASONS, compactCount, timeAgo } from "../../utils/kings";
import { ModalSheet } from "../ui/ModalSheet";
import { SmartImage } from "../ui/SmartImage";
import { StateView } from "../ui/StateView";
import type { KingsComment } from "../../lib/types";

interface Props {
  videoId: string;
  visible: boolean;
  /** Server-reported total comment count for the video. */
  total?: number;
  onClose: () => void;
  /** Fired when the comment count changes (add / delete) so the feed can sync. */
  onCountChange?: (count: number) => void;
}

/** Bottom sheet with cursor-paginated comments, one level of replies, likes & report. */
export function KingsCommentsSheet({ videoId, visible, total = 0, onClose, onCountChange }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const requireAuth = useAuthGate();

  const H = Math.round(Dimensions.get("window").height * 0.74);
  const bodyH = H - 45 - insets.bottom;

  const [comments, setComments] = useState<KingsComment[]>([]);
  const [count, setCount] = useState(total);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<KingsComment | null>(null);
  const [sending, setSending] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    setCount(total);
  }, [total]);

  const fetchPage = useCallback(
    async (mode: "reset" | "more") => {
      if (busyRef.current) return;
      if (mode === "more" && (!hasMore || !cursor)) return;
      busyRef.current = true;
      setLoading(true);
      if (mode === "reset") setError(null);
      try {
        const res = await KingsApi.comments(videoId, mode === "more" ? cursor : null);
        const page = res.comments || [];
        setComments(prev =>
          mode === "more"
            ? [...prev, ...page.filter(c => !prev.some(p => p.id === c.id))]
            : page
        );
        setCursor(res.nextCursor ?? null);
        setHasMore(!!res.hasMore);
        if (typeof res.total === "number") setCount(res.total);
      } catch (e) {
        if (mode === "reset") setError(e instanceof Error ? e.message : "Couldn't load comments");
      } finally {
        busyRef.current = false;
        setLoading(false);
      }
    },
    [videoId, cursor, hasMore]
  );

  // Fresh list every time the sheet opens for a video.
  useEffect(() => {
    if (!visible) return;
    setComments([]);
    setCursor(null);
    setHasMore(true);
    setError(null);
    setText("");
    setReplyTo(null);
    setLoading(true);
    busyRef.current = false;
    void fetchPage("reset");
    // Only re-fetch when the sheet/video changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, videoId]);

  const patchComment = (id: string, patch: Partial<KingsComment>) =>
    setComments(prev => prev.map(c => (c.id === id ? { ...c, ...patch } : c)));

  const send = async () => {
    const value = text.trim();
    if (!value || sending) return;
    if (!requireAuth("Sign in to join the conversation.")) return;
    setSending(true);
    try {
      const res = await KingsApi.addComment(videoId, {
        text: value,
        ...(replyTo ? { parentCommentId: replyTo.id } : {}),
      });
      const created = res.comment;
      if (replyTo) {
        const parent = replyTo;
        setComments(prev =>
          prev.map(c =>
            c.id === parent.id
              ? { ...c, replies: [...(c.replies || []), created], repliesCount: (c.repliesCount || 0) + 1 }
              : c
          )
        );
      } else {
        setComments(prev => [created, ...prev]);
      }
      setCount(c => c + 1);
      onCountChange?.(count + 1);
      setText("");
      setReplyTo(null);
    } catch (e) {
      Alert.alert("Couldn't post", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setSending(false);
    }
  };

  const toggleLike = async (c: KingsComment) => {
    if (!requireAuth("Sign in to like comments.")) return;
    const liked = !c.liked;
    const before = { liked: c.liked, likes: c.likes };
    patchComment(c.id, { liked, likes: (c.likes || 0) + (liked ? 1 : -1) });
    try {
      const res = liked ? await KingsApi.likeComment(c.id) : await KingsApi.unlikeComment(c.id);
      patchComment(c.id, { liked: res.liked, likes: res.likes });
    } catch {
      patchComment(c.id, before);
    }
  };

  const removeComment = async (c: KingsComment) => {
    try {
      await KingsApi.deleteComment(c.id);
      setComments(prev => prev.filter(x => x.id !== c.id));
      setCount(v => Math.max(0, v - 1));
      onCountChange?.(Math.max(0, count - 1));
    } catch (e) {
      Alert.alert("Couldn't delete", e instanceof Error ? e.message : "Please try again.");
    }
  };

  const onLongPressComment = (c: KingsComment) => {
    if (c.isMine) {
      Alert.alert("Delete comment?", "This can't be undone.", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            setCount(v => Math.max(0, v - 1));
            void removeComment(c);
          },
        },
      ]);
    } else {
      reportVideo();
    }
  };

  const reportVideo = () => {
    if (!requireAuth("Sign in to report this video.")) return;
    Alert.alert(
      "Report video",
      "Why are you reporting this?",
      [
        ...KINGS_REPORT_REASONS.map(reason => ({
          text: reason,
          onPress: () => {
            KingsApi.report(videoId, { reason })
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

  const renderComment = ({ item }: { item: KingsComment }) => (
    <View style={styles.row}>
      <SmartImage uri={item.userAvatar} label="" style={styles.avatar} />
      <View style={{ flex: 1 }}>
        <View style={styles.metaRow}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1} allowFontScaling={false}>
            {item.userName || "User"}
          </Text>
          <Text style={[styles.time, { color: colors.textMuted }]} allowFontScaling={false}>
            {timeAgo(item.createdAt)}
          </Text>
        </View>
        <Pressable onLongPress={() => onLongPressComment(item)}>
          <Text style={[styles.body, { color: colors.text }]} allowFontScaling={false}>
            {item.text}
          </Text>
        </Pressable>
        <View style={styles.actionsRow}>
          <Pressable onPress={() => setReplyTo(item)} hitSlop={6} accessibilityRole="button">
            <Text style={[styles.actionText, { color: colors.textMuted }]} allowFontScaling={false}>
              Reply
            </Text>
          </Pressable>
          <Pressable
            onPress={() => toggleLike(item)}
            hitSlop={6}
            style={styles.likeBtn}
            accessibilityRole="button"
            accessibilityLabel="Like comment"
          >
            <Ionicons
              name={item.liked ? "heart" : "heart-outline"}
              size={15}
              color={item.liked ? colors.primary : colors.textMuted}
            />
            {(item.likes || 0) > 0 ? (
              <Text style={[styles.likeCount, { color: colors.textMuted }]} allowFontScaling={false}>
                {compactCount(item.likes)}
              </Text>
            ) : null}
          </Pressable>
        </View>

        {(item.replies || []).map(reply => (
          <View key={reply.id} style={styles.reply}>
            <SmartImage uri={reply.userAvatar} label="" style={styles.replyAvatar} />
            <View style={{ flex: 1 }}>
              <View style={styles.metaRow}>
                <Text style={[styles.name, styles.replyName, { color: colors.text }]} numberOfLines={1} allowFontScaling={false}>
                  {reply.userName || "User"}
                </Text>
                <Text style={[styles.time, { color: colors.textMuted }]} allowFontScaling={false}>
                  {timeAgo(reply.createdAt)}
                </Text>
              </View>
              <Text style={[styles.body, { color: colors.text }]} allowFontScaling={false}>
                {reply.text}
              </Text>
              <View style={styles.actionsRow}>
                <Pressable onPress={() => setReplyTo(item)} hitSlop={6} accessibilityRole="button">
                  <Text style={[styles.actionText, { color: colors.textMuted }]} allowFontScaling={false}>
                    Reply
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => toggleLike(reply)}
                  hitSlop={6}
                  style={styles.likeBtn}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name={reply.liked ? "heart" : "heart-outline"}
                    size={14}
                    color={reply.liked ? colors.primary : colors.textMuted}
                  />
                  {(reply.likes || 0) > 0 ? (
                    <Text style={[styles.likeCount, { color: colors.textMuted }]} allowFontScaling={false}>
                      {compactCount(reply.likes)}
                    </Text>
                  ) : null}
                </Pressable>
              </View>
            </View>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <ModalSheet visible={visible} onClose={onClose} height={H}>
      <KeyboardAvoidingView
        style={{ height: bodyH }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>
            Comments{count > 0 ? ` · ${compactCount(count)}` : ""}
          </Text>
          <Pressable onPress={reportVideo} hitSlop={8} accessibilityLabel="Report video" style={styles.headerBtn}>
            <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
          </Pressable>
          <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close comments" style={styles.headerBtn}>
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
        </View>

        {error && comments.length === 0 ? (
          <StateView
            visible
            kind="error"
            title="Couldn't load comments"
            message={error}
            onRetry={() => void fetchPage("reset")}
            style={{ flex: 1 }}
          />
        ) : loading && comments.length === 0 ? (
          <StateView visible kind="loading" style={{ flex: 1 }} />
        ) : comments.length === 0 ? (
          <StateView
            visible
            kind="empty"
            title="No comments yet"
            message="Be the first to say something nice."
            style={{ flex: 1 }}
          />
        ) : (
          <FlatList
            data={comments}
            keyExtractor={c => c.id}
            renderItem={renderComment}
            contentContainerStyle={{ paddingBottom: 16 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onEndReached={() => void fetchPage("more")}
            onEndReachedThreshold={0.4}
            ListFooterComponent={
              loading ? <ActivityIndicator style={{ marginVertical: 14 }} color={colors.primary} /> : undefined
            }
          />
        )}

        {replyTo ? (
          <View style={[styles.replyBanner, { backgroundColor: colors.chipBg }]}>
            <Text style={[styles.replyBannerText, { color: colors.textMuted }]} numberOfLines={1}>
              Replying to {replyTo.userName || "comment"}
            </Text>
            <Pressable onPress={() => setReplyTo(null)} hitSlop={8} accessibilityLabel="Cancel reply">
              <Ionicons name="close-circle" size={17} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}

        <View style={[styles.inputRow, { borderTopColor: colors.border }]}>
          <TextInput
            style={[styles.input, { color: colors.text, backgroundColor: colors.chipBg }]}
            placeholder={replyTo ? "Write a reply…" : "Add a comment…"}
            placeholderTextColor={colors.textMuted}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={600}
          />
          <Pressable
            onPress={send}
            disabled={sending || !text.trim()}
            style={[
              styles.sendBtn,
              { backgroundColor: colors.primary, opacity: sending || !text.trim() ? 0.5 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Send comment"
          >
            {sending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="send" size={17} color="#fff" />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 10,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(128,128,128,0.18)",
  },
  title: { flex: 1, fontSize: 16, fontWeight: "800" },
  headerBtn: { paddingHorizontal: 6, paddingVertical: 4 },
  row: { flexDirection: "row", gap: 10, paddingTop: 14 },
  avatar: { width: 36, height: 36, borderRadius: 18 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { fontSize: 13.5, fontWeight: "700", flexShrink: 1 },
  replyName: { fontSize: 12.5 },
  time: { fontSize: 11.5 },
  body: { fontSize: 14, lineHeight: 20, marginTop: 3 },
  actionsRow: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: 6 },
  actionText: { fontSize: 12.5, fontWeight: "700" },
  likeBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  likeCount: { fontSize: 12, fontWeight: "600" },
  reply: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: "rgba(128,128,128,0.2)",
  },
  replyAvatar: { width: 28, height: 28, borderRadius: 14 },
  replyBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 8,
  },
  replyBannerText: { fontSize: 12.5, fontWeight: "600", flex: 1 },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    maxHeight: 110,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 1,
  },
});
