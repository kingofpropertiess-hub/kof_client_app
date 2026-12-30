import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";

export interface DropdownOption<T extends string> {
  key: T;
  label: string;
  count?: number;
}

interface Props<T extends string> {
  value: T;
  options: DropdownOption<T>[];
  onChange: (key: T) => void;
  placeholder?: string;
}

/** Lightweight dropdown filter — no extra dependency, theme-aware. */
export function DropdownSelect<T extends string>({ value, options, onChange, placeholder = "Select" }: Props<T>) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.key === value);

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        style={[
          styles.trigger,
          { backgroundColor: colors.surface, borderColor: open ? colors.primary : colors.border },
        ]}
        accessibilityRole="button"
        accessibilityLabel={current?.label || placeholder}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.label, { color: colors.textMuted }]} numberOfLines={1}>
            {current?.label || placeholder}
          </Text>
        </View>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={colors.textMuted} />
      </Pressable>

      {open ? (
        <>
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close dropdown" />
          <View style={[styles.menu, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {options.map((o) => {
              const selected = o.key === value;
              return (
                <Pressable
                  key={o.key}
                  onPress={() => {
                    onChange(o.key);
                    setOpen(false);
                  }}
                  style={[styles.option, selected && { backgroundColor: colors.chipBg }]}
                >
                  <Text style={[styles.optionText, { color: selected ? colors.primary : colors.text }]} numberOfLines={1}>
                    {o.label}
                    {o.count !== undefined ? ` (${o.count})` : ""}
                  </Text>
                  {selected ? <Ionicons name="checkmark" size={16} color={colors.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, zIndex: 20 },
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
  },
  label: { fontSize: 12.5, fontWeight: "700" },
  backdrop: {
    position: "absolute",
    top: 0,
    left: -400,
    right: -400,
    bottom: -1200,
    zIndex: 20,
  },
  menu: {
    position: "absolute",
    top: 46,
    left: 0,
    right: 0,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 4,
    zIndex: 30,
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  option: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 10 },
  optionText: { flex: 1, fontSize: 12.5, fontWeight: "700" },
});
