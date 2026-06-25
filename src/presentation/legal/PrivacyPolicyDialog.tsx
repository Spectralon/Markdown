/**
 * PrivacyPolicyDialog — first-launch privacy-policy popup for the `legal` build.
 *
 * Presentational only. Visibility + persistence are owned by `useLegalAcceptance`
 * and the gate by `legalConfig`; this component just renders a themed modal with:
 *   - a short notice,
 *   - a tappable link to the privacy policy (URL from `app.json` extra, opened
 *     with `Linking.openURL` — same pattern as the markdown viewer's external
 *     links), and
 *   - a single "Agree & Continue" action that calls `onAccept`.
 *
 * Themed via the existing `useTheme` hook so it matches light/dark/dracula. The
 * dialog is non-dismissible by back/tap-outside on purpose: acknowledging the
 * policy is the only way forward on first launch (a legal-consent gate).
 */
import React from "react";
import {
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useTheme } from "@/presentation/hooks/useTheme";

import { getPrivacyPolicyUrl } from "./legalConfig";

export interface PrivacyPolicyDialogProps {
  /** Whether the modal is shown. */
  visible: boolean;
  /** Called when the user agrees; persists acceptance and dismisses. */
  onAccept: () => void;
}

export default function PrivacyPolicyDialog({
  visible,
  onAccept,
}: PrivacyPolicyDialogProps): React.ReactElement | null {
  const { colors } = useTheme();
  const url = getPrivacyPolicyUrl();

  const openPolicy = (): void => {
    if (!url) {
      return;
    }
    Linking.openURL(url).catch(() => {
      // Ignore unsupported/invalid URLs — acceptance still proceeds.
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      // Android hardware back must NOT dismiss the consent gate.
      onRequestClose={() => {
        /* intentionally swallow back press */
      }}
      testID="legal-privacy-dialog"
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          accessibilityViewIsModal
          accessibilityRole="alert"
        >
          <Text style={[styles.title, { color: colors.primaryText }]}>
            Privacy Policy
          </Text>

          <Text style={[styles.body, { color: colors.secondaryText }]}>
            By continuing, you agree to our Privacy Policy, which explains how
            this app handles your data.
          </Text>

          {url ? (
            <Pressable
              onPress={openPolicy}
              testID="legal-privacy-link"
              accessibilityRole="link"
              hitSlop={8}
            >
              <Text style={[styles.link, { color: colors.accentBlue }]}>
                Read the Privacy Policy
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={onAccept}
            testID="legal-privacy-accept"
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.button,
              {
                backgroundColor: colors.accentBlue,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text style={[styles.buttonText, { color: colors.background }]}>
              Agree &amp; Continue
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 12,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 16,
  },
  link: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 24,
    textDecorationLine: "underline",
  },
  button: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "700",
  },
});
