import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRoute, useNavigation } from "@react-navigation/native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { KingsApi } from "../../lib/api";
import type { KingsMessage } from "../../lib/types";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { StateView } from "../../components/ui/StateView";
import { SmartImage } from "../../components/ui/SmartImage";
import { clockTime } from "../../utils/kings";
import { goBackSafe } from "../../utils/goBack";

export function KingsChatScreen() {
  const { colors } = useTheme();
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { conversationId, peer } = route.params as {
    conversationId: string;
    peer: { id: string; name: string; avatar?: string | null; role?: string };
  };
  /** Partners (vendors) are never chatted with from the customer app. */
  const vendorPeer = peer?.role === "vendor";

  const [messages, setMessages] = useState<KingsMessage[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList<KingsMessage>>(null);
  const lastTypingSent = useRef(0);
  const focused = useRef(true);

  const merge = useCallback((incoming: KingsMessage[], prepend = false) => {
    setMessages((prev) => {
      const byId = new Map<string, KingsMessage>();
      if (prepend) for (const m of incoming) byId.set(m.id, m);
      for (const m of prev) byId.set(m.id, m);
      if (!prepend) for (const m of incoming) byId.set(m.id, m);
      return [...byId.values()].sort((a, b) => {
        const ta = new Date(a.createdAt || 0).getTime();
        const tb = new Date(b.createdAt || 0).getTime();
        return ta - tb;
      });
    });
  }, []);

  const load = useCallback(async (reset = true, nextCursor: string | null = null, quiet = false) => {
    if (!quiet) {
      if (reset) setLoading(true);
    }
    setError(null);
    try {
      const res = await KingsApi.messages(conversationId, reset ? null : nextCursor);
      const page = Array.isArray(res?.messages) ? res.messages : [];
      merge(page, !reset);
      setCursor(res?.nextCursor ?? null);
      setHasMore(Boolean(res?.hasMore));
    } catch (e: unknown) {
      if (!quiet) setError(e instanceof Error ? e.message : "Could not load messages");
    } finally {
      setLoading(false);
    }
  }, [conversationId, merge]);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      void load(true, null, true);
      return () => {
        focused.current = false;
      };
    }, [load])
  );

  // Polling replaces websockets — the existing stack has no realtime layer.
  useEffect(() => {
    const interval = setInterval(() => {
      if (focused.current && AppState.currentState === "active") void load(true, null, true);
    }, 4000);
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    if (messages.length) {
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    }
  }, [messages.length]);

  const send = async (override?: { messageType: "video"; sharedVideoId: string }) => {
    if (vendorPeer) return;
    const body = override || { text: text.trim() };
    if (!override && !text.trim()) return;
    setSending(true);
    try {
      const res = await KingsApi.sendMessage(conversationId, body as any);
      if (res.message) merge([res.message]);
      if (!override) setText("");
    } catch (e: unknown) {
      Alert.alert("Error", e instanceof Error ? e.message : "Could not send message");
    } finally {
      setSending(false);
    }
  };

  // Ephemeral typing heartbeat (server expires it via TTL).
  const notifyTyping = (value: string) => {
    if (!value.trim()) return;
    const now = Date.now();
    if (now - lastTypingSent.current < 2500) return;
    lastTypingSent.current = now;
    void KingsApi.typing(conversationId).catch(() => {});
  };

  const openSharedVideo = (id: string) => {
    nav.navigate("Kings", { focusVideoId: id });
  };

  const openSharedListing = (m: KingsMessage) => {
    if (!m.sharedListingId) return;
    const id = String(m.sharedListingId);
    if (m.sharedListingType === "Stay") nav.navigate("StayDetail", { id });
    else nav.navigate("PropertyDetail", { id });
  };

  const renderBubble = ({ item }: { item: KingsMessage }) => {
    const mine = Boolean(item.isMine);
    return (
      <View style={[styles.row, mine ? styles.rowMine : styles.rowTheirs]}>
        {!mine ? <SmartImage uri={peer.avatar} style={styles.miniAvatar} label={peer.name?.slice(0, 1)} /> : null}
        <View
          style={[
            styles.bubble,
            {
              backgroundColor: mine ? colors.primary : colors.surface,
              borderColor: mine ? colors.primary : colors.border,
            },
          ]}
        >
          {item.sharedVideo ? (
            <Pressable onPress={() => openSharedVideo(item.sharedVideo!.id)} style={styles.videoCard}>
              <SmartImage uri={item.sharedVideo.thumbnailUrl} style={styles.videoThumb} label="KINGS" />
              <View style={styles.videoMeta}>
                <Text style={styles.videoBadge}>KINGS</Text>
                <Text style={styles.videoCaption} numberOfLines={2}>
                  {item.sharedVideo.caption || "Watch this KINGS"}
                </Text>
                {item.sharedVideo.creatorName ? (
                  <Text style={styles.videoCreator} numberOfLines={1}>
                    {item.sharedVideo.creatorName}
                  </Text>
                ) : null}
              </View>
              <Ionicons name="play-circle" size={22} color={mine ? "#fff" : colors.primary} />
            </Pressable>
          ) : null}

          {item.sharedListingId ? (
            <Pressable onPress={() => openSharedListing(item)} style={styles.listingCard}>
              <Ionicons name="business-outline" size={18} color={mine ? "#fff" : colors.primary} />
              <Text style={[styles.listingText, { color: mine ? "#fff" : colors.text }]}>
                View {item.sharedListingType === "Stay" ? "Stay" : "Property"}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={mine ? "#fff" : colors.textMuted} />
            </Pressable>
          ) : null}

          {item.text ? (
            <Text style={[styles.body, { color: mine ? "#fff" : colors.text }]}>{item.text}</Text>
          ) : null}

          <View style={styles.metaRow}>
            <Text style={[styles.meta, { color: mine ? "rgba(255,255,255,0.78)" : colors.textMuted }]}>
              {clockTime(item.createdAt)}
            </Text>
            {mine ? (
              <Ionicons
                name={item.readAt ? "checkmark-done" : "checkmark-outline"}
                size={13}
                color={item.readAt ? "#fff" : "rgba(255,255,255,0.65)"}
              />
            ) : null}
          </View>
        </View>
      </View>
    );
  };

  const headerMenu = () => {
    const actions: { text: string; style?: "destructive" | "cancel"; onPress?: () => void }[] = [
      { text: "View profile", onPress: () => nav.navigate("KingsProfile", { id: peer.id }) },
      {
        text: "Block user",
        style: "destructive",
        onPress: () =>
          Alert.alert("Block this user?", "They won't be able to see your KINGS or message you.", [
            { text: "Cancel", style: "cancel" },
            {
              text: "Block",
              style: "destructive",
              onPress: async () => {
                try {
                  await KingsApi.block(peer.id);
                  goBackSafe(nav);
                } catch (e: unknown) {
                  Alert.alert("Error", e instanceof Error ? e.message : "Could not block user");
                }
              },
            },
          ]),
      },
      {
        text: "Delete conversation",
        style: "destructive",
        onPress: () =>
          Alert.alert("Delete conversation?", "This hides the chat from your inbox.", [
            { text: "Cancel", style: "cancel" },
            {
              text: "Delete",
              style: "destructive",
              onPress: async () => {
                try {
                  await KingsApi.deleteConversation(conversationId);
                  goBackSafe(nav);
                } catch (e: unknown) {
                  Alert.alert("Error", e instanceof Error ? e.message : "Could not delete chat");
                }
              },
            },
          ]),
      },
      { text: "Cancel", style: "cancel" },
    ];
    Alert.alert("", "", actions);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top", "bottom"]}>
      <ScreenHeader
        title={peer.name || "Chat"}
        subtitle={peer.role === "vendor" ? "Business" : undefined}
        onBack={() => goBackSafe(nav)}
        right={
          <Pressable onPress={headerMenu} hitSlop={8} style={styles.menuBtn} accessibilityLabel="Chat options">
            <Ionicons name="ellipsis-vertical" size={21} color={colors.text} />
          </Pressable>
        }
      />

      {loading ? (
        <StateView visible kind="loading" />
      ) : error ? (
        <StateView visible kind="error" title="Couldn't load chat" message={error} onRetry={() => void load(true)} />
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
        >
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderBubble}
            contentContainerStyle={styles.list}
            onEndReached={() => {
              if (hasMore && cursor) void load(false, cursor);
            }}
            onEndReachedThreshold={0.4}
            ListEmptyComponent={
              <StateView
                visible
                kind="empty"
                full={false}
                title="Say hello"
                message="Messages you send here are private."
              />
            }
          />

          {vendorPeer ? (
            // Old / deep-linked partner thread — read-only, no composer.
            <View style={[styles.inputBar, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Ionicons name="lock-closed-outline" size={16} color={colors.textMuted} />
              <Text style={[styles.blockedText, { color: colors.textMuted }]} allowFontScaling={false}>
                Chatting with business accounts isn’t available.
              </Text>
            </View>
          ) : (
            <View style={[styles.inputBar, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <TextInput
                value={text}
                onChangeText={(v) => {
                  setText(v);
                  notifyTyping(v);
                }}
                placeholder="Message…"
                placeholderTextColor={colors.textMuted}
                multiline
                maxLength={4000}
                style={[styles.input, { color: colors.text }]}
              />
              <Pressable
                onPress={() => void send()}
                disabled={sending || !text.trim()}
                style={[styles.sendBtn, { backgroundColor: text.trim() ? colors.primary : colors.chipBg }]}
                accessibilityLabel="Send message"
              >
                <Ionicons name="send" size={18} color={text.trim() ? "#fff" : colors.textMuted} />
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  menuBtn: { padding: 8 },
  list: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 18, gap: 10 },
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  rowMine: { justifyContent: "flex-end" },
  rowTheirs: { justifyContent: "flex-start" },
  miniAvatar: { width: 28, height: 28, borderRadius: 14 },
  bubble: { maxWidth: "78%", borderRadius: 16, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, gap: 6 },
  body: { fontSize: 14.5, lineHeight: 20 },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4 },
  meta: { fontSize: 10.5 },
  videoCard: { flexDirection: "row", alignItems: "center", gap: 8, padding: 6, borderRadius: 10, backgroundColor: "rgba(128,128,128,0.14)" },
  videoThumb: { width: 44, height: 58, borderRadius: 6 },
  videoMeta: { flex: 1, gap: 2 },
  videoBadge: { fontSize: 10, fontWeight: "900", letterSpacing: 0.8, color: "#E11D48" },
  videoCaption: { fontSize: 12.5, fontWeight: "700", lineHeight: 17 },
  videoCreator: { fontSize: 11, opacity: 0.7 },
  listingCard: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  listingText: { flex: 1, fontSize: 13, fontWeight: "700" },
  inputBar: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1 },
  input: { flex: 1, fontSize: 14.5, maxHeight: 100, paddingVertical: 6 },
  blockedText: { flex: 1, fontSize: 13, fontWeight: "600" },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
