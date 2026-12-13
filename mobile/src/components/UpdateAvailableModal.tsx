import React, { useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  Modal,
  TouchableOpacity,
  Dimensions,
  Platform,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  runOnJS,
} from "react-native-reanimated";
import {
  VAULTR_MOBILE_VERSION,
  formatReleaseAssetSize,
} from "@vaultr/core";
import { Download, ExternalLink, ArrowRight, X } from "lucide-react-native";
import { Illustration } from "./Illustration";
import { useUpdateStore } from "../store/updateStore";
import { vaultAlert } from "../store/alertStore";
import { colors } from "../theme/colors";

const { width } = Dimensions.get("window");

const OPEN_EASING = Easing.bezier(0.16, 1, 0.3, 1);
const CLOSE_EASING = Easing.bezier(0.2, 0, 0, 1);

export function UpdateAvailableModal() {
  const {
    popupVisible,
    latestRelease,
    dismissForNow,
    skipCurrentUpdate,
    openDirectDownload,
    openReleasesPage,
  } = useUpdateStore();

  const [isClosing, setIsClosing] = useState(false);
  const pendingActionRef = useRef<(() => Promise<unknown> | void) | null>(null);

  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.96);
  const translateY = useSharedValue(10);

  useEffect(() => {
    if (popupVisible) {
      setIsClosing(false);
      pendingActionRef.current = null;
      opacity.value = withTiming(1, { duration: 240, easing: OPEN_EASING });
      scale.value = withTiming(1, { duration: 240, easing: OPEN_EASING });
      translateY.value = withTiming(0, { duration: 240, easing: OPEN_EASING });
    } else {
      opacity.value = withTiming(0, { duration: 160, easing: CLOSE_EASING });
      scale.value = withTiming(0.96, { duration: 160, easing: CLOSE_EASING });
      translateY.value = withTiming(6, { duration: 160, easing: CLOSE_EASING });
    }
  }, [popupVisible]);

  const flushPendingAction = async () => {
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    setIsClosing(false);
    if (action) {
      await action();
    }
  };

  const animateCloseThenRun = (action: () => Promise<unknown> | void) => {
    if (isClosing) return;
    setIsClosing(true);
    pendingActionRef.current = action;
    opacity.value = withTiming(0, { duration: 160, easing: CLOSE_EASING });
    scale.value = withTiming(0.96, { duration: 160, easing: CLOSE_EASING });
    translateY.value = withTiming(6, { duration: 160, easing: CLOSE_EASING }, (finished) => {
      if (finished) {
        runOnJS(flushPendingAction)();
      }
    });
  };

  const handleDownloadPress = () => {
    animateCloseThenRun(async () => {
      const ok = await openDirectDownload();
      if (!ok) {
        vaultAlert.alert(
          "Unable to Open Browser",
          "Could not launch the external browser automatically. Please check Software Updates in Settings.",
          undefined,
          { illustration: "system-update_pc33" }
        );
      }
    });
  };

  const handleReleasesPress = () => {
    animateCloseThenRun(async () => {
      const ok = await openReleasesPage();
      if (!ok) {
        vaultAlert.alert(
          "Unable to Open GitHub",
          "Could not open the GitHub Releases page automatically.",
          undefined,
          { illustration: "system-update_pc33" }
        );
      }
    });
  };

  const handleLater = () => animateCloseThenRun(dismissForNow);
  const handleSkip = () => animateCloseThenRun(skipCurrentUpdate);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const surfaceStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }, { translateY: translateY.value }],
  }));

  if (!popupVisible || !latestRelease) return null;

  const apkAsset = Platform.OS === "android" ? latestRelease.apkAsset : null;
  const apkSizeLabel = apkAsset ? formatReleaseAssetSize(apkAsset.sizeBytes) : "";
  const highlights = latestRelease.highlights.slice(0, 3);

  return (
    <Modal
      visible={popupVisible}
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={handleLater}
    >
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={handleLater}
        />

        <Animated.View style={[styles.surface, surfaceStyle]}>
          {/* Top-right Close */}
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={handleLater}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <X size={20} color="#737373" />
          </TouchableOpacity>

          {/* Hero Illustration with subtle ambient glow */}
          <View style={styles.illustrationWrap}>
            <View style={styles.illustrationGlow} />
            <Illustration name="system-update_pc33" width={176} height={124} />
          </View>

          {/* Minimal Version Delta Pill */}
          <View style={styles.versionDeltaPill}>
            <Text style={styles.versionOldText}>v{VAULTR_MOBILE_VERSION}</Text>
            <ArrowRight size={11} color={colors.warning} />
            <Text style={styles.versionNewText}>{latestRelease.tagName}</Text>
          </View>

          {/* Headline & Release Notes */}
          <View style={styles.content}>
            <Text style={styles.title}>Update Available</Text>
            <Text style={styles.subtitle} numberOfLines={2}>
              {latestRelease.title || `VaultR ${latestRelease.tagName} is ready to download.`}
            </Text>

            {highlights.length > 0 && (
              <View style={styles.highlightsList}>
                {highlights.map((bullet, idx) => (
                  <View key={`hl-${idx}`} style={styles.highlightRow}>
                    <View style={styles.highlightDot} />
                    <Text style={styles.highlightText} numberOfLines={2}>
                      {bullet}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Action Hierarchy */}
          <View style={styles.actions}>
            {apkAsset ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleDownloadPress}
                activeOpacity={0.85}
              >
                <Download size={16} color="#09090b" />
                <Text style={styles.primaryBtnText}>
                  {apkSizeLabel ? `Download APK (${apkSizeLabel})` : "Download APK"}
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleReleasesPress}
                activeOpacity={0.85}
              >
                <ExternalLink size={16} color="#09090b" />
                <Text style={styles.primaryBtnText}>Open GitHub Releases</Text>
              </TouchableOpacity>
            )}

            {apkAsset && (
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={handleReleasesPress}
                activeOpacity={0.78}
              >
                <ExternalLink size={14} color="#d4d4d8" />
                <Text style={styles.secondaryBtnText}>View on GitHub Releases</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Subtle Dismissal Links */}
          <View style={styles.footerLinks}>
            <TouchableOpacity
              onPress={handleLater}
              hitSlop={{ top: 8, bottom: 8, left: 10, right: 10 }}
              activeOpacity={0.7}
            >
              <Text style={styles.footerLinkText}>Remind Later</Text>
            </TouchableOpacity>
            <Text style={styles.footerDot}>•</Text>
            <TouchableOpacity
              onPress={handleSkip}
              hitSlop={{ top: 8, bottom: 8, left: 10, right: 10 }}
              activeOpacity={0.7}
            >
              <Text style={styles.footerLinkText}>Skip {latestRelease.tagName}</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  surface: {
    width: width - 48,
    maxWidth: 380,
    backgroundColor: "#09090b",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(38,38,38,0.8)",
    padding: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 30,
    elevation: 20,
    position: "relative",
    alignItems: "center",
  },
  closeBtn: {
    position: "absolute",
    top: 16,
    right: 16,
    zIndex: 10,
    padding: 8,
  },
  illustrationWrap: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    marginTop: -6,
  },
  illustrationGlow: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(245, 158, 11, 0.08)",
    top: 8,
  },
  versionDeltaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: "rgba(251, 191, 36, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(251, 191, 36, 0.22)",
    marginBottom: 10,
  },
  versionOldText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#a3a3a3",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  versionNewText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.warning,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  content: {
    width: "100%",
    alignItems: "center",
    marginBottom: 22,
  },
  title: {
    fontSize: 19,
    fontWeight: "700",
    color: "#f4f4f5",
    letterSpacing: -0.4,
    marginBottom: 6,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13.5,
    color: "#a3a3a3",
    lineHeight: 19,
    textAlign: "center",
  },
  highlightsList: {
    width: "100%",
    marginTop: 14,
    gap: 7,
    paddingHorizontal: 4,
  },
  highlightRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  highlightDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.warning,
    marginTop: 6.5,
    flexShrink: 0,
  },
  highlightText: {
    flex: 1,
    fontSize: 12,
    color: "#a1a1aa",
    lineHeight: 17,
  },
  actions: {
    width: "100%",
    gap: 10,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#f4f4f5",
    borderRadius: 14,
    paddingVertical: 13,
    minHeight: 48,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#09090b",
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 14,
    paddingVertical: 13,
    minHeight: 48,
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: "500",
    color: "#d4d4d8",
  },
  footerLinks: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 16,
  },
  footerLinkText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#737373",
  },
  footerDot: {
    fontSize: 11,
    color: "#404040",
  },
});
