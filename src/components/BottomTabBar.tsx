import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "react-native-vector-icons/Ionicons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { fonts, useTheme } from "../theme/ThemeProvider";

/**
 * Premium footer navigation dock:
 * Home · Search · KINGS · Style · To-Let (raised primary FAB) · Bookings · AI · Profile
 */

type IconName = string;

interface Item {
  route: string;
  label: string;
  icon: IconName;
  activeIcon: IconName;
}

const ITEMS: Item[] = [
  { route: "Home", label: "Home", icon: "home-outline", activeIcon: "home" },
  { route: "Style", label: "Style", icon: "color-palette-outline", activeIcon: "color-palette" },
  { route: "Bookings", label: "Bookings", icon: "calendar-outline", activeIcon: "calendar" },
  { route: "Profile", label: "Profile", icon: "person-outline", activeIcon: "person" },
  // Rendered between Home and the center FAB (see JSX below).
  { route: "Kings", label: "KINGS", icon: "play-circle-outline", activeIcon: "play-circle" },
  { route: "Search", label: "Search", icon: "search-outline", activeIcon: "search" },
];

/** Routes that belong to the Home discovery flow. */
const HOME_FLOW = ["Home", "Explore", "Stays"];

export function BottomTabBar({ state, navigation }: BottomTabBarProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const currentRoute = state.routes[state.index]?.name ?? "Home";
  const isActive = (route: string) =>
    route === "Home" ? HOME_FLOW.includes(currentRoute) : currentRoute === route;

  const activePillBg = isDark ? "rgba(251,91,126,0.18)" : "rgba(225,29,72,0.10)";
  const aiPillBg = isDark ? "rgba(251,91,126,0.14)" : "rgba(225,29,72,0.08)";

  const navigateTo = (route: string) => {
    const target = state.routes.find(r => r.name === route);
    if (!target) return;
    const event = navigation.emit({
      type: "tabPress",
      target: target.key,
      canPreventDefault: true,
    });
    if (!event.defaultPrevented) navigation.navigate(route);
  };

  const openAiChat = () => {
    (navigation.getParent() as any)?.navigate("AiChat");
  };

  const renderItem = (item: Item) => {
    const active = isActive(item.route);
    const tint = active ? colors.primary : colors.textMuted;
    return (
      <Pressable
        key={item.route}
        onPress={() => navigateTo(item.route)}
        style={({ pressed }) => [styles.item, pressed && { opacity: 0.75 }]}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={item.label}
        hitSlop={6}
      >
        <View style={[styles.iconPill, active && { backgroundColor: activePillBg }]}>
          <Ionicons name={active ? item.activeIcon : item.icon} size={20} color={tint} />
        </View>
        <Text
          style={[styles.label, { color: tint }, active && styles.labelActive]}
          numberOfLines={1}
          allowFontScaling={false}
        >
          {item.label}
        </Text>
      </Pressable>
    );
  };

  const toLetActive = isActive("ToLet");

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 10),
        },
      ]}
    >
      <View style={styles.row}>
        {renderItem(ITEMS[0])}
        {renderItem(ITEMS[5])}
        {renderItem(ITEMS[4])}
        {renderItem(ITEMS[1])}

        {/* Center raised To-Let action */}
        <Pressable
          onPress={() => navigateTo("ToLet")}
          style={({ pressed }) => [styles.item, pressed && { opacity: 0.9 }]}
          accessibilityRole="tab"
          accessibilityState={{ selected: toLetActive }}
          accessibilityLabel="To-Let"
          hitSlop={6}
        >
          <View
            style={[
              styles.fab,
              {
                backgroundColor: colors.primary,
                borderColor: colors.tabBar,
                shadowColor: colors.primary,
              },
            ]}
          >
            <Ionicons name={toLetActive ? "key" : "search"} size={21} color={colors.onPrimary} />
          </View>
          <Text
            style={[styles.label, styles.labelActive, { color: colors.primary }]}
            numberOfLines={1}
            allowFontScaling={false}
          >
            To-Let
          </Text>
        </Pressable>

        {renderItem(ITEMS[2])}

        {/* AI Assistant quick launch */}
        <Pressable
          onPress={openAiChat}
          style={({ pressed }) => [styles.item, pressed && { opacity: 0.75 }]}
          accessibilityRole="button"
          accessibilityLabel="AI Assistant"
          hitSlop={6}
        >
          <View style={[styles.iconPill, { backgroundColor: aiPillBg }]}>
            <Ionicons name="sparkles" size={18} color={colors.primary} />
          </View>
          <Text
            style={[styles.label, { color: colors.text }]}
            numberOfLines={1}
            allowFontScaling={false}
          >
            AI
          </Text>
        </Pressable>

        {renderItem(ITEMS[3])}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: 1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 8,
    shadowColor: "#0F172A",
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -5 },
    elevation: 16,
  },
  row: {
    flexDirection: "row",
    height: 56,
    paddingHorizontal: 2,
    overflow: "visible",
    alignItems: "center",
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "visible",
  },
  iconPill: {
    width: 38,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 3,
  },
  label: {
    fontSize: 10,
    lineHeight: 13,
    fontFamily: fonts.medium,
    fontWeight: "600",
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
  labelActive: {
    fontWeight: "800",
  },
  fab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -24,
    marginBottom: 3,
    shadowOpacity: 0.36,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 10,
  },
});
