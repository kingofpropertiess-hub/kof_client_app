import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { launchCamera, launchImageLibrary } from "react-native-image-picker";
import Video from "react-native-video";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { useAuth } from "../../auth/AuthProvider";
import { KingsApi } from "../../lib/api";
import { KINGS_CATEGORIES, KINGS_VISIBILITIES } from "../../utils/kings";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { StateView } from "../../components/ui/StateView";
import { Button } from "../../components/ui/Button";
import { goBackSafe } from "../../utils/goBack";

/** Server-enforced bounds: 5–90 s (pickers cap capture at 60 s). */
const MIN_SECONDS = 5;
const MAX_SECONDS = 90;
const PICKER_DURATION_LIMIT = 60;

interface PickedVideo {
  uri: string;
  fileName?: string;
  type?: string;
  fileSize?: number;
  duration?: number;
}

/** Upload a KINGS: pick → validate → XHR upload with progress → create. */
export function KingsUploadScreen() {
  const { colors } = useTheme();
  const nav = useNavigation<any>();
  const { user } = useAuth();

  const [video, setVideo] = useState<PickedVideo | null>(null);
  const [durationError, setDurationError] = useState<string | null>(null);
  const [thumbnailUri, setThumbnailUri] = useState<string | null>(null);

  const [caption, setCaption] = useState("");
  const [category, setCategory] = useState("");
  const [hashtagInput, setHashtagInput] = useState("");
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [city, setCity] = useState("");
  const [locality, setLocality] = useState("");
  const [visibility, setVisibility] = useState("public");

  const [phase, setPhase] = useState<"idle" | "uploading" | "creating">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const uploadedRef = useRef<{ videoUrl: string; thumbnailUrl?: string; duration?: number } | null>(null);

  useEffect(
    () => () => {
      // Cancel any in-flight upload when leaving the screen.
      abortRef.current?.abort();
    },
    []
  );

  const validateDuration = (seconds?: number) => {
    if (seconds === undefined || seconds === null || !isFinite(seconds)) {
      setDurationError(null);
      return true;
    }
    if (seconds < MIN_SECONDS) {
      setDurationError(`Your video is ${Math.round(seconds)}s long — KINGS needs at least ${MIN_SECONDS} seconds.`);
      return false;
    }
    if (seconds > MAX_SECONDS) {
      setDurationError(`Your video is ${Math.round(seconds)}s long — KINGS videos must be ${MAX_SECONDS} seconds or shorter.`);
      return false;
    }
    setDurationError(null);
    return true;
  };

  /** react-native-image-picker v8 no longer requests runtime permissions itself. */
  const ensureCameraPermissions = async (): Promise<boolean> => {
    if (Platform.OS !== "android") return true;
    try {
      const grants = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.CAMERA,
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      ]);
      const ok =
        grants[PermissionsAndroid.PERMISSIONS.CAMERA] === PermissionsAndroid.RESULTS.GRANTED &&
        grants[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED;
      if (!ok) {
        Alert.alert(
          "Permissions needed",
          "Camera and microphone access are required to record KINGS videos. Please enable them in Android settings."
        );
      }
      return ok;
    } catch (e) {
      Alert.alert("Permissions needed", e instanceof Error ? e.message : "Could not request camera access.");
      return false;
    }
  };

  const pickVideo = async (source: "library" | "camera") => {
    if (source === "camera" && !(await ensureCameraPermissions())) return;
    const options = {
      mediaType: "video" as const,
      videoQuality: "high" as const,
      durationLimit: PICKER_DURATION_LIMIT,
      maxWidth: 1080,
      maxHeight: 1920,
      saveToPhotos: false,
    };
    try {
      const res = source === "library" ? await launchImageLibrary(options) : await launchCamera(options);
      if (res.didCancel) return;
      if (res.errorCode) {
        Alert.alert(
          "Couldn't open " + (source === "library" ? "gallery" : "camera"),
          res.errorMessage || "Please check app permissions and try again."
        );
        return;
      }
      const asset = res.assets?.[0];
      if (!asset?.uri) return;
      if (!validateDuration(asset.duration)) {
        // Keep the picked file visible so the user sees which video was rejected.
        setVideo({
          uri: asset.uri,
          fileName: asset.fileName,
          type: asset.type,
          fileSize: asset.fileSize,
          duration: asset.duration,
        });
        uploadedRef.current = null;
        return;
      }
      setVideo({
        uri: asset.uri,
        fileName: asset.fileName,
        type: asset.type,
        fileSize: asset.fileSize,
        duration: asset.duration,
      });
      setDurationError(null);
      uploadedRef.current = null;
      setError(null);
    } catch (e) {
      Alert.alert("Something went wrong", e instanceof Error ? e.message : "Please try again.");
    }
  };

  const pickThumbnail = async () => {
    const res = await launchImageLibrary({ mediaType: "photo", maxWidth: 720, maxHeight: 1280 });
    if (res.didCancel || res.errorCode) return;
    const uri = res.assets?.[0]?.uri;
    if (uri) setThumbnailUri(uri);
  };

  const addHashtags = () => {
    const parts = hashtagInput
      .split(/[\s,]+/)
      .map(p => p.replace(/^#+/, "").trim().toLowerCase())
      .filter(Boolean);
    if (parts.length === 0) return;
    setHashtags(prev => {
      const next = [...prev];
      parts.forEach(p => {
        const tag = p.slice(0, 24);
        if (!next.includes(tag) && next.length < 10) next.push(tag);
      });
      return next;
    });
    setHashtagInput("");
  };

  const validateForm = (): string | null => {
    if (!video) return "Pick a video first.";
    if (durationError) return durationError;
    if (!caption.trim()) return "Add a caption so viewers know what this is.";
    if (!category) return "Choose a category for your KINGS.";
    return null;
  };

  const submit = async (status?: "draft") => {
    if (phase !== "idle") return;
    if (!user) {
      Alert.alert("Sign in to continue", "You need an account to upload a KINGS video.");
      return;
    }
    const formError = validateForm();
    if (formError) {
      setError(formError);
      return;
    }
    setError(null);

    try {
      // 1) Upload the file once (retry re-uses it if it already succeeded).
      if (!uploadedRef.current) {
        setPhase("uploading");
        setProgress(0);
        const controller = new AbortController();
        abortRef.current = controller;
        const uploaded = await KingsApi.uploadVideo(
          {
            uri: video!.uri,
            name: video!.fileName || "kings-video.mp4",
            type: video!.type || "video/mp4",
            duration: video!.duration,
          },
          {
            onProgress: setProgress,
            signal: controller.signal,
            thumbnailUri: thumbnailUri || undefined,
          }
        );
        if (!uploaded?.videoUrl) throw new Error("The server didn't return a video URL. Please retry.");
        uploadedRef.current = {
          videoUrl: uploaded.videoUrl,
          thumbnailUrl: uploaded.thumbnailUrl,
          duration: uploaded.duration,
        };
      }

      // 2) Create the KINGS record.
      setPhase("creating");
      await KingsApi.create({
        videoUrl: uploadedRef.current.videoUrl,
        ...(uploadedRef.current.thumbnailUrl ? { thumbnailUrl: uploadedRef.current.thumbnailUrl } : {}),
        caption: caption.trim(),
        category,
        hashtags,
        duration: Math.round(uploadedRef.current.duration ?? video!.duration ?? 0),
        city: city.trim() || undefined as never,
        locality: locality.trim() || undefined as never,
        visibility,
        ...(status === "draft" ? { status: "draft" as const } : {}),
      });

      Alert.alert(
        status === "draft" ? "Draft saved" : "KINGS submitted!",
        status === "draft"
          ? "Your draft is saved. Finish it anytime from My KINGS."
          : "Your video is live — or under review while our team checks it. Track it in My KINGS.",
        [
          { text: "Done", onPress: () => goBackSafe(nav) },
          { text: "My KINGS", onPress: () => nav.replace("KingsMyKings") },
        ]
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Upload failed. Please retry.";
      if (msg.includes("cancelled")) {
        setError("Upload cancelled — press Publish to try again.");
      } else {
        setError(msg);
      }
    } finally {
      abortRef.current = null;
      setPhase("idle");
    }
  };

  const cancelUpload = () => {
    abortRef.current?.abort();
  };

  if (!user) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Create KINGS" onBack={() => goBackSafe(nav)} />
        <StateView
          visible
          kind="empty"
          title="Sign in to upload"
          message="KINGS uploads are tied to your account so followers can find you."
          actionLabel="Sign in"
          onAction={() => nav.navigate("Login", { fromGuest: true })}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Create KINGS"
        subtitle="Short property videos · 5–90 seconds"
        onBack={() => goBackSafe(nav)}
        right={
          <Pressable onPress={() => nav.navigate("KingsMyKings")} hitSlop={8} style={styles.headBtn}>
            <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 13.5 }}>My KINGS</Text>
          </Pressable>
        }
      />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Picker */}
          {!video ? (
            <View style={[styles.pickerBox, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Ionicons name="videocam-outline" size={38} color={colors.primary} />
              <Text style={[styles.pickerTitle, { color: colors.text }]}>Pick a video</Text>
              <Text style={[styles.pickerSub, { color: colors.textMuted }]}>
                Record a tour, walkthrough or showcase — {MIN_SECONDS}–{MAX_SECONDS}s long.
              </Text>
              <View style={styles.pickerRow}>
                <Pressable
                  onPress={() => void pickVideo("library")}
                  style={[styles.pickBtn, { backgroundColor: colors.primary }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="images-outline" size={16} color="#fff" />
                  <Text style={styles.pickBtnText}>Gallery</Text>
                </Pressable>
                <Pressable
                  onPress={() => void pickVideo("camera")}
                  style={[styles.pickBtn, { backgroundColor: colors.chipBg, borderWidth: 1, borderColor: colors.border }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="camera-outline" size={16} color={colors.text} />
                  <Text style={[styles.pickBtnText, { color: colors.text }]}>Record</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={[styles.previewBox, { borderColor: colors.border }]}>
              <Video
                source={{ uri: video.uri }}
                style={styles.previewVideo}
                paused
                resizeMode="cover"
                playInBackground={false}
              />
              <View style={styles.previewMeta}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.previewTitle, { color: colors.text }]} numberOfLines={1}>
                    {video.fileName || "Selected video"}
                  </Text>
                  <Text style={[styles.previewSub, { color: colors.textMuted }]}>
                    {video.duration ? `${Math.round(video.duration)}s` : "Duration set by server"}
                    {video.fileSize ? ` · ${(video.fileSize / (1024 * 1024)).toFixed(1)} MB` : ""}
                  </Text>
                </View>
                <Pressable onPress={() => void pickVideo("library")} hitSlop={8} style={styles.changeBtn}>
                  <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 13 }}>Change</Text>
                </Pressable>
              </View>
              {durationError ? (
                <View style={[styles.durationErr, { backgroundColor: colors.chipBg }]}>
                  <Ionicons name="alert-circle" size={15} color={colors.danger} />
                  <Text style={[styles.durationErrText, { color: colors.danger }]}>{durationError}</Text>
                </View>
              ) : null}
            </View>
          )}

          {/* Caption */}
          <View>
            <Text style={[styles.label, { color: colors.text }]}>Caption</Text>
            <TextInput
              style={[styles.textArea, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
              placeholder="Tell viewers about this property…"
              placeholderTextColor={colors.textMuted}
              value={caption}
              onChangeText={setCaption}
              multiline
              maxLength={500}
              textAlignVertical="top"
            />
          </View>

          {/* Category */}
          <View>
            <Text style={[styles.label, { color: colors.text }]}>Category *</Text>
            <View style={styles.chipWrap}>
              {KINGS_CATEGORIES.map(c => {
                const active = category === c.key;
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => setCategory(c.key)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.chipBg,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.chipText, { color: active ? colors.onPrimary : colors.text }]}>
                      {c.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Hashtags */}
          <View>
            <Text style={[styles.label, { color: colors.text }]}>Hashtags</Text>
            <View style={[styles.hashRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <TextInput
                style={[styles.hashInput, { color: colors.text }]}
                placeholder="Add #tags, press enter"
                placeholderTextColor={colors.textMuted}
                value={hashtagInput}
                onChangeText={setHashtagInput}
                autoCapitalize="none"
                onSubmitEditing={addHashtags}
                returnKeyType="done"
              />
              <Pressable onPress={addHashtags} hitSlop={6} style={styles.hashAdd}>
                <Ionicons name="add-circle" size={24} color={colors.primary} />
              </Pressable>
            </View>
            {hashtags.length > 0 ? (
              <View style={[styles.chipWrap, { marginTop: 8 }]}>
                {hashtags.map(tag => (
                  <Pressable
                    key={tag}
                    onPress={() => setHashtags(prev => prev.filter(t => t !== tag))}
                    style={[styles.chip, { backgroundColor: colors.chipBg, borderColor: colors.primary }]}
                    accessibilityLabel={`Remove #${tag}`}
                  >
                    <Text style={[styles.chipText, { color: colors.text }]}>#{tag}</Text>
                    <Ionicons name="close" size={13} color={colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>

          {/* Location */}
          <View style={styles.locRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.text }]}>City</Text>
              <TextInput
                style={[styles.field, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
                placeholder="Jaipur"
                placeholderTextColor={colors.textMuted}
                value={city}
                onChangeText={setCity}
                autoCapitalize="words"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.text }]}>Locality</Text>
              <TextInput
                style={[styles.field, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
                placeholder="Vaishali Nagar"
                placeholderTextColor={colors.textMuted}
                value={locality}
                onChangeText={setLocality}
                autoCapitalize="words"
              />
            </View>
          </View>

          {/* Visibility */}
          <View>
            <Text style={[styles.label, { color: colors.text }]}>Who can see this</Text>
            <View style={styles.chipWrap}>
              {KINGS_VISIBILITIES.map(v => {
                const active = visibility === v.key;
                return (
                  <Pressable
                    key={v.key}
                    onPress={() => setVisibility(v.key)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.chipBg,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Ionicons
                      name={v.key === "public" ? "globe-outline" : v.key === "followers" ? "people-outline" : "lock-closed-outline"}
                      size={14}
                      color={active ? colors.onPrimary : colors.text}
                    />
                    <Text style={[styles.chipText, { color: active ? colors.onPrimary : colors.text }]}>
                      {v.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Custom thumbnail (optional) */}
          <Pressable
            onPress={() => void pickThumbnail()}
            style={[styles.thumbRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityRole="button"
          >
            <Ionicons name="image-outline" size={18} color={colors.primary} />
            <Text style={[styles.thumbText, { color: colors.text }]}>
              {thumbnailUri ? "Custom thumbnail selected — tap to change" : "Choose a custom thumbnail (optional)"}
            </Text>
            {thumbnailUri ? (
              <Pressable onPress={() => setThumbnailUri(null)} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </Pressable>

          {/* Upload progress */}
          {phase === "uploading" ? (
            <View style={[styles.progressBox, { backgroundColor: colors.chipBg }]}>
              <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
                <View style={[styles.progressFill, { width: `${progress}%`, backgroundColor: colors.primary }]} />
              </View>
              <View style={styles.progressRow}>
                <Text style={[styles.progressText, { color: colors.text }]}>Uploading… {progress}%</Text>
                <Pressable onPress={cancelUpload} hitSlop={8}>
                  <Text style={{ color: colors.danger, fontWeight: "800", fontSize: 13 }}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
          {phase === "creating" ? (
            <View style={styles.creatingRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={{ color: colors.textMuted, fontSize: 13.5 }}>Publishing your KINGS…</Text>
            </View>
          ) : null}

          {error ? (
            <View style={[styles.errorBox, { backgroundColor: colors.chipBg }]}>
              <Ionicons name="alert-circle" size={16} color={colors.danger} />
              <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
            </View>
          ) : null}

          {/* Actions */}
          <View style={styles.actionsRow}>
            <Button
              label={phase === "idle" ? "Save draft" : "…"}
              variant="outline"
              disabled={phase !== "idle"}
              onPress={() => void submit("draft")}
              style={{ flex: 1 }}
            />
            <Button
              label={phase === "idle" ? (uploadedRef.current ? "Retry & publish" : "Publish") : "…"}
              disabled={phase !== "idle"}
              onPress={() => void submit()}
              style={{ flex: 1 }}
            />
          </View>
          <Text style={[styles.note, { color: colors.textMuted }]}>
            New videos may be reviewed before going public. You can track the status in My KINGS.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headBtn: { paddingHorizontal: 8, paddingVertical: 8 },
  pickerBox: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: 18,
    padding: 22,
    alignItems: "center",
    gap: 6,
  },
  pickerTitle: { fontSize: 16.5, fontWeight: "800", marginTop: 4 },
  pickerSub: { fontSize: 13, textAlign: "center", lineHeight: 18 },
  pickerRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  pickBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
  },
  pickBtnText: { color: "#fff", fontSize: 14.5, fontWeight: "800" },
  previewBox: { borderRadius: 16, overflow: "hidden", borderWidth: 1 },
  previewVideo: { width: "100%", height: 220, backgroundColor: "#000" },
  previewMeta: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12 },
  previewTitle: { fontSize: 14, fontWeight: "700" },
  previewSub: { fontSize: 12, marginTop: 2 },
  changeBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  durationErr: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 10,
    margin: 10,
    marginTop: 0,
    borderRadius: 10,
  },
  durationErrText: { flex: 1, fontSize: 12.5, fontWeight: "600", lineHeight: 17 },
  label: { fontSize: 13.5, fontWeight: "800", marginBottom: 7 },
  textArea: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 13,
    fontSize: 15,
    minHeight: 96,
    lineHeight: 21,
  },
  field: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, height: 48, fontSize: 15 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: { fontSize: 13.5, fontWeight: "700" },
  hashRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
  },
  hashInput: { flex: 1, fontSize: 15, paddingVertical: 13 },
  hashAdd: { paddingLeft: 8 },
  locRow: { flexDirection: "row", gap: 10 },
  thumbRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 13,
  },
  thumbText: { flex: 1, fontSize: 13.5, fontWeight: "600" },
  progressBox: { borderRadius: 12, padding: 13, gap: 9 },
  progressTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },
  progressRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  progressText: { fontSize: 13, fontWeight: "700" },
  creatingRow: { flexDirection: "row", alignItems: "center", gap: 10, justifyContent: "center" },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderRadius: 12,
  },
  errorText: { flex: 1, fontSize: 13, fontWeight: "600", lineHeight: 18 },
  actionsRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  note: { fontSize: 12, textAlign: "center", lineHeight: 17 },
});
