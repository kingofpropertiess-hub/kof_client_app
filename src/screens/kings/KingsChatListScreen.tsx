import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { useAuth } from "../../auth/AuthProvider";
import { useAuthGate } from "../../auth/useAuthGate";
import { KingsApi } from "../../lib/api";
import type { KingsConversation } from "../../lib/types";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { StateView } from "../../components/ui/StateView";
import { SmartImage } from "../../components/ui/SmartImage";
import { timeAgo } from "../../utils/kings";
import { goBackSafe } from "../../utils/goBack";

export function KingsChatListScreen() {
  const { colors } = useTheme();
  const nav = useNavigation<any>();
  const { user } = useAuth();
  const requireAuth = useAuthGate();
  const mounted = useRef(true);

  const [items, setItems] = useState<KingsConversation[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [totalUnread, setTotalUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async (reset = true, nextCursor: string | null = null, quiet = false) => {
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }
    if (!quiet) {
      if (reset) setLoading(true);
      else setLoadingMore(true);
    }
    setError(null);
    try {
      const res = await KingsApi.conversations(reset ? null : nextCursor);
      if (!mounted.current) return;
      // Customers never chat with partners — hide vendor threads from the inbox.
      const page = (res.conversations || []).filter((c) => c.peer?.role !== "vendor");
      setItems((prev) => (reset ? page : [...prev, ...page]));
      setCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
      setTotalUnread(res.totalUnread ?? 0);
    } catch (e: unknown) {
      if (!quiet && mounted.current) {
        setError(e instanceof Error ? e.message : "Could not load messages");
      }
    } finally {
      if (mounted.current) {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void load(true, null, true);
    }, [load])
  );

  // Poll lightly while the inbox is visible (no socket infra in this app).
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      if (AppState.currentState === "active") void load(true, null, true);
    }, 30000);
    return () => clearInterval(interval);
  }, [load, user]);

  const deleteChat = (c: KingsConversation) => {
    Alert.alert("Delete conversation?", "This hides the chat from your inbox.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await KingsApi.deleteConversation(c.id);
            if (mounted.current) setItems((prev) => prev.filter((x) => x.id !== c.id));
          } catch (e: unknown) {
            Alert.alert("Error", e instanceof Error ? e.message : "Could not delete chat");
          }
        },
      },
    ]);
  };

  const renderItem = ({ item }: { item: KingsConversation }) => (
    <Pressable
      onPress={() =>
        nav.navigate("KingsChat", {
          conversationId: item.id,
          peer: item.peer,
        })
      }
      onLongPress={() => deleteChat(item)}
      style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <SmartImage uri={item.peer.avatar} style={styles.avatar} label={item.peer.name?.slice(0, 1)} />
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {item.peer.name || "User"}
          </Text>
          <Text style={[styles.time, { color: colors.textMuted }]}>{timeAgo(item.lastMessageAt)}</Text>
        </View>
        <View style={styles.rowBottom}>
          <Text
            style={[
              styles.preview,
              { color: item.unreadCount ? colors.text : colors.textMuted },
            ]}
            numberOfLines={1}
          >
            {item.typing ? "typing…" : item.lastMessagePreview || "Start a conversation"}
          </Text>
          {item.unreadCount ? (
            <View style={[styles.badge, { backgroundColor: colors.primary }]}>
              <Text style={styles.badgeText}>{item.unreadCount > 99 ? "99+" : item.unreadCount}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      <ScreenHeader
        title="Messages"
        subtitle={totalUnread > 0 ? `${totalUnread} unread` : "Your KINGS chats"}
        onBack={() => goBackSafe(nav)}
        right={
          <Pressable
            onPress={() => {
              if (requireAuth("Sign in to chat")) void load(true);
            }}
            hitSlop={8}
            style={styles.refreshBtn}
            accessibilityLabel="Refresh messages"
          >
            <Ionicons name="refresh-outline" size={21} color={colors.text} />
          </Pressable>
        }
      />

      {!user ? (
        <StateView
          visible
          kind="empty"
          title="Sign in to chat"
          message="Message creators and share KINGS directly."
          actionLabel="Sign in"
          onAction={() => nav.navigate("Login")}
        />
      ) : loading ? (
        <StateView visible kind="loading" />
      ) : error ? (
        <StateView visible kind="error" title="Couldn't load messages" message={error} onRetry={() => void load(true)} />
      ) : items.length === 0 ? (
        <StateView
          visible
          kind="empty"
          title="No conversations yet"
          message="Tap a creator's avatar in KINGS and choose Message to start a chat."
          actionLabel="Explore KINGS"
          onAction={() => nav.navigate("Kings")}
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={colors.primary} />}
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
  refreshBtn: { padding: 8 },
  list: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, borderWidth: 1 },
  avatar: { width: 46, height: 46, borderRadius: 23 },
  rowBody: { flex: 1, gap: 5 },
  rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  name: { fontSize: 14.5, fontWeight: "700", flex: 1 },
  time: { fontSize: 11 },
  rowBottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  preview: { fontSize: 13, flex: 1 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  footer: { alignItems: "center", paddingVertical: 14 },
});
