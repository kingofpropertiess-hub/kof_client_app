import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useTheme } from "../../theme/ThemeProvider";
import { useAuth } from "../../auth/AuthProvider";
import { KingsApi } from "../../lib/api";
import { FieldErrors, hasErrors, validateContact } from "../../utils/validation";
import { ModalSheet } from "../ui/ModalSheet";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";

interface Props {
  videoId: string;
  visible: boolean;
  onClose: () => void;
}

/**
 * Enquiry form for sale / rental / PG / style videos → POST /kings/:id/enquiry.
 * Duplicate submissions inside the server's 10-minute window surface the
 * backend's own 429 message inline.
 */
export function KingsEnquirySheet({ videoId, visible, onClose }: Props) {
  const { colors } = useTheme();
  const { user } = useAuth();

  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible && user) {
      setForm({
        name: user.fullName || [user.firstName, user.lastName].filter(Boolean).join(" ") || "",
        email: user.email || "",
        phone: user.phone || "",
      });
    }
  }, [visible, user]);

  const reset = () => {
    setErrors({});
    setDone(null);
    setError(null);
    setSubmitting(false);
    setMessage("");
  };

  const submit = async () => {
    const errs = validateContact(form);
    setErrors(errs);
    if (hasErrors(errs) || !message.trim()) {
      if (!message.trim()) setError("Please add a short message about what you're looking for.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await KingsApi.enquiry(videoId, {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        message: message.trim(),
      });
      setDone(res.message || "Your enquiry has been sent to the seller.");
    } catch (e) {
      // Includes the server's 429 duplicate-submission message.
      setError(e instanceof Error ? e.message : "Couldn't send enquiry. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const close = () => {
    onClose();
    // Reset after the slide-out so reopening starts clean.
    setTimeout(reset, 300);
  };

  if (done) {
    return (
      <ModalSheet visible={visible} onClose={close} title="Enquiry sent">
        <View style={styles.doneWrap}>
          <View style={[styles.doneIcon, { backgroundColor: colors.success }]}>
            <Ionicons name="checkmark" size={34} color="#fff" />
          </View>
          <Text style={[styles.doneTitle, { color: colors.text }]}>Enquiry sent!</Text>
          <Text style={[styles.doneMsg, { color: colors.textMuted }]}>{done}</Text>
          <Button label="Done" onPress={close} style={{ alignSelf: "stretch", marginTop: 18 }} />
        </View>
      </ModalSheet>
    );
  }

  return (
    <ModalSheet visible={visible} onClose={close} title="Send enquiry">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ gap: 12, paddingTop: 4, paddingBottom: 8 }}
      >
        <Text style={[styles.intro, { color: colors.textMuted }]}>
          Share a few details and the seller will reach out to you directly.
        </Text>

        <Input
          label="Name"
          value={form.name}
          onChangeText={v => setForm(f => ({ ...f, name: v }))}
          error={errors.name}
          placeholder="Your full name"
        />
        <Input
          label="Email"
          value={form.email}
          onChangeText={v => setForm(f => ({ ...f, email: v }))}
          error={errors.email}
          placeholder="you@example.com"
          keyboardType="email-address"
        />
        <Input
          label="Phone"
          value={form.phone}
          onChangeText={v => setForm(f => ({ ...f, phone: v }))}
          error={errors.phone}
          placeholder="10-digit mobile number"
          keyboardType="phone-pad"
        />
        <Input
          label="Message"
          value={message}
          onChangeText={setMessage}
          placeholder="I'm interested in this property…"
          multiline
          style={{ minHeight: 90 }}
          textAlignVertical="top"
        />

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: colors.chipBg }]}>
            <Ionicons name="alert-circle" size={16} color={colors.danger} />
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </View>
        ) : null}

        <Button
          label={submitting ? "Sending…" : "Send enquiry"}
          loading={submitting}
          onPress={submit}
          style={{ height: 48 }}
        />
        {submitting ? (
          <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: -4 }} />
        ) : null}
      </KeyboardAvoidingView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: 13.5, lineHeight: 19 },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 10,
    borderRadius: 10,
  },
  errorText: { flex: 1, fontSize: 13, fontWeight: "600", lineHeight: 18 },
  doneWrap: { alignItems: "center", paddingVertical: 26, gap: 8 },
  doneIcon: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  doneTitle: { fontSize: 19, fontWeight: "900" },
  doneMsg: { fontSize: 14, textAlign: "center", lineHeight: 20, maxWidth: 300 },
});
