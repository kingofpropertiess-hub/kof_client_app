import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { useAuth } from "../../auth/AuthProvider";
import { useAuthGate } from "../../auth/useAuthGate";
import { KingsApi } from "../../lib/api";
import type { KingsVideo } from "../../lib/types";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { StateView } from "../../components/ui/StateView";
import { SmartImage } from "../../components/ui/SmartImage";
import { Button } from "../../components/ui/Button";
import { compactCount, moderationPill, timeAgo } from "../../utils/kings";
import { goBackSafe } from "../../utils/goBack";

const STATUS_FILTERS = [
  { key: "", label: "All" },
  { key: "live", label: "Live" },
  { key: "draft", label: "Drafts" },
  { key: "under_review", label: "In Review" },
  { key: "rejected", label: "Rejected" },
];

export function KingsMyKingsScreen() {
  const { colors } = useTheme();
  const nav = useNavigation<any>();
  const { user } = useAuth();
  const requireAuth = useAuthGate();

  const [status, setStatus] = useState("");
  const [videos, setVideos] = useState<KingsVideo[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState<KingsVideo | null>(null);
  const [caption, setCaption] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (reset = true, nextCursor: string | null = null) => {
    if (!user) {
      setVideos([]);
      setLoading(false);
      return;
    }
    if (reset) setLoading(true);
    else setLoadingMore(true);
    setError(null);
    try {
      const res = await KingsApi.mine(status || undefined, nextCursor);
      setVideos((prev) => (reset ? res.videos || [] : [...prev, ...(res.videos || [])]));
      setCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not load your KINGS");
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, [status, user]);

  useEffect(() => {
    void load(true);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load(true);
    }, [load])
  );

  const onRefresh = () => {
    setRefreshing(true);
    void load(true);
  };

  const onEndReached = () => {
    if (hasMore && cursor && !loadingMore) void load(false, cursor);
  };

  const confirmDelete = (v: KingsVideo) => {
    Alert.alert("Delete KINGS?", "This removes the video from your KINGS and the feed.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await KingsApi.remove(v.id);
            setVideos((prev) => prev.filter((x) => x.id !== v.id));
          } catch (e: unknown) {
            Alert.alert("Error", e instanceof Error ? e.message : "Could not delete this KINGS");
          }
        },
      },
    ]);
  };

  const openEdit = (v: KingsVideo) => {
    if (!requireAuth("Sign in to edit your KINGS")) return;
    setEditing(v);
    setCaption(v.caption || "");
  };

  const saveCaption = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const res = await KingsApi.update(editing.id, { caption: caption.trim() });
      if (res.video) {
        setVideos((prev) => prev.map((v) => (v.id === editing.id ? { ...v, ...res.video } : v)));
      } else {
        void load(true);
      }
      setEditing(null);
    } catch (e: unknown) {
      Alert.alert("Error", e instanceof Error ? e.message : "Could not update caption");
    } finally {
      setSaving(false);
    }
  };

  const renderItem = ({ item }: { item: KingsVideo }) => {
    const pill = moderationPill(item.moderationStatus);
    return (
      <Pressable
        onPress={() => openEdit(item)}
        style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <SmartImage uri={item.thumbnailUrl} style={styles.thumb} label="KINGS cover" />
        <View style={styles.cardBody}>
          <View style={styles.cardTop}>
            <View style={[styles.pill, { backgroundColor: pill.bg }]}>
              <Text style={[styles.pillText, { color: pill.color }]}>{pill.label}</Text>
            </View>
            <Text style={[styles.time, { color: colors.textMuted }]}>{timeAgo(item.createdAt)}</Text>
          </View>
          <Text style={[styles.caption, { color: colors.text }]} numberOfLines={2}>
            {item.caption || "Untitled KINGS"}
          </Text>
          {item.listing?.title ? (
            <Text style={[styles.listing, { color: colors.textMuted }]} numberOfLines={1}>
              <Ionicons name="business-outline" size={12} /> {item.listing.title}
            </Text>
          ) : null}
          <View style={styles.stats}>
            <Ionicons name="play-outline" size={13} color={colors.textMuted} />
            <Text style={[styles.statText, { color: colors.textMuted }]}>
              {compactCount(item.counts?.views)}
            </Text>
            <Ionicons name="heart-outline" size={13} color={colors.textMuted} />
            <Text style={[styles.statText, { color: colors.textMuted }]}>
              {compactCount(item.counts?.likes)}
            </Text>
            <Ionicons name="chatbubble-outline" size={13} color={colors.textMuted} />
            <Text style={[styles.statText, { color: colors.textMuted }]}>
              {compactCount(item.counts?.comments)}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => confirmDelete(item)}
          hitSlop={8}
          style={styles.deleteBtn}
          accessibilityLabel="Delete KINGS"
        >
          <Ionicons name="trash-outline" size={18} color={colors.danger} />
        </Pressable>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      <ScreenHeader
        title="My KINGS"
        subtitle={user ? "Manage your videos" : undefined}
        onBack={() => goBackSafe(nav)}
        right={
          <Pressable
            onPress={() => {
              if (requireAuth("Sign in to create KINGS")) nav.navigate("KingsUpload");
            }}
            style={[styles.addBtn, { backgroundColor: colors.primary }]}
            accessibilityLabel="Create KINGS"
          >
            <Ionicons name="add" size={22} color="#fff" />
          </Pressable>
        }
      />

      <View style={styles.chipsRow}>
        <FlatList
          horizontal
          data={STATUS_FILTERS}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.key || "all"}
          contentContainerStyle={styles.chipsContent}
          renderItem={({ item }) => {
            const active = status === item.key;
            return (
              <Pressable
                onPress={() => setStatus(item.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.chipBg,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? "#fff" : colors.textMuted }]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>

      {!user ? (
        <StateView
          visible
          kind="empty"
          title="Sign in to see your KINGS"
          message="Your uploaded videos and their review status appear here."
          actionLabel="Sign in"
          onAction={() => nav.navigate("Login")}
        />
      ) : loading ? (
        <StateView visible kind="loading" />
      ) : error ? (
        <StateView visible kind="error" title="Couldn't load KINGS" message={error} onRetry={() => void load(true)} />
      ) : videos.length === 0 ? (
        <StateView
          visible
          kind="empty"
          title={status ? "Nothing here yet" : "You haven't posted a KINGS yet"}
          message={status ? "Try another status filter." : "Show off a property or stay in a short vertical video."}
          actionLabel={status ? undefined : "Create KINGS"}
          onAction={status ? undefined : () => nav.navigate("KingsUpload")}
        />
      ) : (
        <FlatList
          data={videos}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          onEndReached={onEndReached}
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

      <Modal visible={Boolean(editing)} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Edit caption</Text>
            <TextInput
              value={caption}
              onChangeText={setCaption}
              multiline
              maxLength={600}
              placeholder="Write a caption…"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
            />
            <View style={styles.modalActions}>
              <Button label="Cancel" variant="ghost" onPress={() => setEditing(null)} />
              <Button label="Save" loading={saving} onPress={() => void saveCaption()} />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  addBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  chipsRow: { paddingVertical: 10 },
  chipsContent: { paddingHorizontal: 16, gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18, borderWidth: 1 },
  chipText: { fontSize: 13, fontWeight: "700" },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  card: { flexDirection: "row", borderRadius: 14, borderWidth: 1, padding: 10, gap: 12, alignItems: "center" },
  thumb: { width: 66, height: 92, borderRadius: 9 },
  cardBody: { flex: 1, gap: 5 },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, alignSelf: "flex-start" },
  pillText: { fontSize: 10.5, fontWeight: "800" },
  time: { fontSize: 11 },
  caption: { fontSize: 14, fontWeight: "700", lineHeight: 19 },
  listing: { fontSize: 12, flexDirection: "row", alignItems: "center" },
  stats: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  statText: { fontSize: 11.5, marginRight: 6 },
  deleteBtn: { padding: 8 },
  footer: { alignItems: "center", paddingVertical: 14 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" },
  modalCard: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 30 },
  modalTitle: { fontSize: 17, fontWeight: "800", marginBottom: 12 },
  input: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 96, textAlignVertical: "top", fontSize: 14 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 14 },
});
