import React, { useCallback, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Video from "react-native-video";
import Ionicons from "react-native-vector-icons/Ionicons";

interface Props {
  uri: string;
  poster?: string | null;
  /** True only for the currently viewable item — controls playback. */
  active: boolean;
  /** Global pause (app backgrounded / screen unfocused). */
  paused: boolean;
  /** 0 = muted, 1 = full volume. */
  volume: number;
  height: number;
  onEnded?: () => void;
}

/**
 * One full-screen video: poster image underneath, react-native-video on top.
 * Keeps a single player instance alive per mounted feed item; on playback
 * error it falls back to the thumbnail with a Retry button (remounts the
 * native player via a key bump).
 */
export function KingsVideoPlayer({ uri, poster, active, paused, volume, height, onEnded }: Props) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const playerRef = React.useRef<any>(null);

  // Defensive loop: `repeat` already loops natively, but if `onEnd` fires
  // (some platforms / sources) restart from the top instead of freezing.
  const handleEnded = useCallback(() => {
    try {
      playerRef.current?.seek?.(0);
    } catch {
      // Ignore — native player restarts via `repeat` anyway.
    }
    onEnded?.();
  }, [onEnded]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt(a => a + 1);
  }, []);

  if (failed) {
    return (
      <View style={[styles.fill, { height, backgroundColor: "#000" }]}>
        {poster ? (
          <Image source={{ uri: poster }} style={styles.abs} resizeMode="cover" />
        ) : null}
        <View style={styles.errorWrap}>
          <Ionicons name="play-circle-outline" size={46} color="rgba(255,255,255,0.85)" />
          <Text style={styles.errorText}>This video couldn't play.</Text>
          <Pressable onPress={retry} style={styles.retryBtn} accessibilityRole="button">
            <Ionicons name="refresh" size={15} color="#fff" />
            <Text style={styles.retryLabel}>Retry</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.fill, { height, backgroundColor: "#000" }]}>
      {poster ? (
        <Image source={{ uri: poster }} style={styles.abs} resizeMode="cover" />
      ) : null}
      <Video
        key={attempt}
        ref={playerRef}
        source={{ uri }}
        style={styles.abs}
        paused={paused || !active}
        repeat
        resizeMode="cover"
        volume={volume}
        onEnd={handleEnded}
        onError={() => setFailed(true)}
        playInBackground={false}
        playWhenInactive={false}
        ignoreSilentSwitch="ignore"
        progressUpdateInterval={500}
        useTextureView={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { overflow: "hidden" },
  abs: { ...StyleSheet.absoluteFill },
  errorWrap: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", gap: 8 },
  errorText: { color: "rgba(255,255,255,0.9)", fontSize: 14, fontWeight: "600" },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.4)",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    marginTop: 4,
  },
  retryLabel: { color: "#fff", fontSize: 13.5, fontWeight: "700" },
});
