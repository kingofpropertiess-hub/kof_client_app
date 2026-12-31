import React, { useCallback, useState } from "react";
import { Animated, Image, Pressable, StyleSheet, Text, View } from "react-native";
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
  // Keep the poster on top of the video surface until playback has actually
  // produced frames. ExoPlayer reaches STATE_READY even while paused, so
  // hiding on onReadyForDisplay reveals a black surface for players that were
  // pre-mounted (active ±1 window) but never played — that black rectangle is
  // what flashed/flickered when scrolling to the next reel.
  const [playing, setPlaying] = useState(false);
  const playerRef = React.useRef<any>(null);
  // Last currentTime seen on the progress channel. It is bookkept on every
  // tick (even while inactive) so a re-activated reel can be proven with the
  // next *advancing* tick instead of trusting a stale paused position.
  const lastTimeRef = React.useRef(-1);

  // The poster covers the surface while the reel is inactive (a paused
  // TextureView can drop to black while it is scrolled away) or until the
  // surface has been proven to render frames since activation.
  const showPoster = !active || !playing;

  // Fade the two poster swaps (over the outgoing reel, onto the incoming
  // reel) so they read as a transition instead of a flicker.
  const posterOpacity = React.useRef(new Animated.Value(1)).current;
  React.useEffect(() => {
    Animated.timing(posterOpacity, {
      toValue: showPoster ? 1 : 0,
      duration: showPoster ? 60 : 200,
      useNativeDriver: true,
    }).start();
  }, [showPoster, posterOpacity]);

  // A new attempt (retry) or source must show the poster again.
  React.useEffect(() => {
    setPlaying(false);
    lastTimeRef.current = -1;
  }, [attempt, uri]);

  // Leaving a reel drops `playing`, so the poster is already mounted on the
  // very frame the reel becomes active again — it can never hide/show within
  // a single activation tick (that gap was the flash on the incoming reel).
  React.useEffect(() => {
    if (!active) setPlaying(false);
  }, [active]);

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
      {/* Thumbnail underneath so an unmounted player still shows artwork */}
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
        // ExoPlayer emits progress at STATE_READY even while paused/buffering,
        // with currentTime stuck at the paused position — and a re-activated
        // reel reports that *stale* position on its first tick (react-native-
        // video#4240: poster dismissed before the first resumed frame reaches
        // the TextureView → black flash). So keep bookkeeping on every tick,
        // but only drop the poster once the clock has advanced since the
        // previous tick while we are active and unpaused: that proves frames
        // are really being decoded and rendered right now.
        onProgress={e => {
          const t = typeof e.currentTime === "number" ? e.currentTime : 0;
          const prev = lastTimeRef.current;
          lastTimeRef.current = t;
          if (!active || paused || prev < 0) return;
          if (t > prev + 0.005) setPlaying(true);
        }}
        playInBackground={false}
        playWhenInactive={false}
        ignoreSilentSwitch="ignore"
        progressUpdateInterval={200}
        // TextureView composites with the view hierarchy, so the frame moves
        // smoothly with the page while scrolling. SurfaceView punches a hole in
        // the window instead, which flickers/black-flashes during paged scrolls.
        useTextureView
      />
      {/* Poster on top of the video surface until the surface is proven to
          render frames; faded rather than swapped so transitions never pop. */}
      {poster ? (
        <Animated.Image
          source={{ uri: poster }}
          style={[styles.abs, { opacity: posterOpacity }]}
          resizeMode="cover"
          pointerEvents="none"
        />
      ) : null}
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
