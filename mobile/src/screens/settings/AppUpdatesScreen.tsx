import React, { useEffect } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  ActivityIndicator,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  VAULTR_BUILD_CHANNEL,
  VAULTR_BUILD_NUMBER,
  VAULTR_GITHUB_REPO_SLUG,
  VAULTR_MOBILE_VERSION,
  formatReleaseAssetSize,
  isNewerVersion,
} from "@vaultr/core";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  History,
  Smartphone,
  Clock,
} from "lucide-react-native";
import { Illustration } from "../../components/Illustration";
import { useUpdateStore } from "../../store/updateStore";
import { vaultAlert } from "../../store/alertStore";
import { colors } from "../../theme/colors";

function formatLastChecked(timestamp: number | null): string {
  if (!timestamp) return "Never checked";
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function formatPublishedDate(iso: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

export function AppUpdatesScreen({ navigation }: any) {
  const {
    hydrated,
    status,
    latestRelease,
    lastCheckedAt,
    errorMessage,
    hydrate,
    checkForUpdates,
    openDirectDownload,
    openReleasesPage,
  } = useUpdateStore();

  useEffect(() => {
    let active = true;
    (async () => {
      await hydrate();
      if (active && !useUpdateStore.getState().lastCheckedAt) {
        await checkForUpdates({ force: true, allowPrompt: false });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const isChecking = status === "checking";
  const hasUpdate = Boolean(
    latestRelease &&
      isNewerVersion(latestRelease.tagName, VAULTR_MOBILE_VERSION, {
        allowPrerelease: VAULTR_BUILD_CHANNEL !== "stable",
      })
  );
  const isErrorState = status === "error" || status === "rate-limited";
  const apkAsset = Platform.OS === "android" ? latestRelease?.apkAsset ?? null : null;
  const apkSize = apkAsset ? formatReleaseAssetSize(apkAsset.sizeBytes) : "";

  const handleManualCheck = () => {
    checkForUpdates({ force: true, allowPrompt: false });
  };

  const handleDirectDownload = async () => {
    const opened = await openDirectDownload();
    if (!opened) {
      vaultAlert.alert(
        "Unable to Open Browser",
        "Could not start the APK download automatically. Try opening the GitHub Releases page instead.",
        undefined,
        { illustration: "system-update_pc33" }
      );
    }
  };

  const handleOpenReleases = async () => {
    const opened = await openReleasesPage();
    if (!opened) {
      vaultAlert.alert(
        "Unable to Open GitHub",
        "Could not launch your browser for GitHub Releases.",
        undefined,
        { illustration: "system-update_pc33" }
      );
    }
  };

  const pillLabel = isChecking
    ? "CHECKING"
    : hasUpdate
    ? "UPDATE READY"
    : isErrorState
    ? "RETRY"
    : "UP TO DATE";

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#09090b" />

      {/* Navigation Header */}
      <View style={styles.navBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <ArrowLeft size={18} color="#f4f4f5" />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Software Updates</Text>
        <View style={{ flex: 1 }} />
        <View
          style={[
            styles.headerPill,
            hasUpdate
              ? styles.headerPillWarn
              : isErrorState
              ? styles.headerPillNeutral
              : styles.headerPillSuccess,
          ]}
        >
          <Text
            style={[
              styles.headerPillText,
              hasUpdate
                ? styles.headerPillTextWarn
                : isErrorState
                ? styles.headerPillTextNeutral
                : styles.headerPillTextSuccess,
            ]}
          >
            {pillLabel}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Main Status Hero Card */}
        <View
          style={[
            styles.heroCard,
            hasUpdate
              ? styles.heroCardWarn
              : !isErrorState && hydrated
              ? styles.heroCardSuccess
              : undefined,
          ]}
        >
          <View style={styles.heroIllustrationWrap}>
            <View
              style={[
                styles.heroGlow,
                {
                  backgroundColor: hasUpdate
                    ? "rgba(245, 158, 11, 0.1)"
                    : "rgba(16, 185, 129, 0.08)",
                },
              ]}
            />
            <Illustration name="system-update_pc33" width={148} height={106} />
          </View>

          <View style={styles.heroTitleRow}>
            {isChecking ? (
              <ActivityIndicator size="small" color={colors.text} />
            ) : hasUpdate ? (
              <Download size={16} color={colors.warning} />
            ) : isErrorState ? (
              <AlertCircle size={16} color={colors.warning} />
            ) : (
              <CheckCircle2 size={16} color={colors.success} />
            )}
            <Text style={styles.heroTitle}>
              {isChecking
                ? "Checking GitHub Releases..."
                : hasUpdate && latestRelease
                ? `VaultR ${latestRelease.tagName} Available`
                : isErrorState
                ? "Unable to Verify Latest Release"
                : `You're Up to Date (v${VAULTR_MOBILE_VERSION})`}
            </Text>
          </View>

          <Text style={styles.heroSubtitle}>
            {isChecking
              ? `Fetching latest release metadata from ${VAULTR_GITHUB_REPO_SLUG}`
              : hasUpdate && latestRelease
              ? apkAsset
                ? `Installed: v${VAULTR_MOBILE_VERSION} • Ready to download direct APK in your browser`
                : `Installed: v${VAULTR_MOBILE_VERSION} • APK asset is pending upload on GitHub Releases`
              : isErrorState && errorMessage
              ? errorMessage
              : `Installed: v${VAULTR_MOBILE_VERSION} • Last checked ${formatLastChecked(lastCheckedAt)}`}
          </Text>

          <View style={styles.heroActions}>
            {hasUpdate && apkAsset ? (
              <>
                <TouchableOpacity
                  style={styles.primaryActionBtn}
                  onPress={handleDirectDownload}
                  activeOpacity={0.85}
                >
                  <Download size={15} color="#09090b" />
                  <Text style={styles.primaryActionText}>
                    {apkSize ? `Download APK (${apkSize})` : "Download APK"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.secondaryActionBtn}
                  onPress={handleOpenReleases}
                  activeOpacity={0.8}
                >
                  <ExternalLink size={14} color="#e4e4e7" />
                  <Text style={styles.secondaryActionText}>View on GitHub Releases</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.primaryActionBtn, isChecking && { opacity: 0.7 }]}
                  onPress={handleManualCheck}
                  disabled={isChecking}
                  activeOpacity={0.85}
                >
                  {isChecking ? (
                    <ActivityIndicator size="small" color="#09090b" />
                  ) : (
                    <RefreshCw size={15} color="#09090b" />
                  )}
                  <Text style={styles.primaryActionText}>
                    {isChecking ? "Checking..." : "Check for Updates"}
                  </Text>
                </TouchableOpacity>

                {(hasUpdate || isErrorState) && (
                  <TouchableOpacity
                    style={styles.secondaryActionBtn}
                    onPress={handleOpenReleases}
                    activeOpacity={0.8}
                  >
                    <ExternalLink size={14} color="#e4e4e7" />
                    <Text style={styles.secondaryActionText}>Open GitHub Releases</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        </View>

        {/* Release Highlights Section */}
        {latestRelease && (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>
              {hasUpdate ? `WHAT'S NEW IN ${latestRelease.tagName.toUpperCase()}` : "LATEST RELEASE NOTES"}
            </Text>
            <View style={styles.card}>
              <View style={styles.releaseHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.releaseName}>{latestRelease.title}</Text>
                  {!!latestRelease.publishedAt && (
                    <View style={styles.publishedRow}>
                      <Clock size={11} color="#71717a" />
                      <Text style={styles.publishedText}>
                        Published {formatPublishedDate(latestRelease.publishedAt)}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.versionTagPill}>
                  <Text style={styles.versionTagText}>{latestRelease.tagName}</Text>
                </View>
              </View>

              {latestRelease.highlights.length > 0 && (
                <View style={styles.releaseHighlights}>
                  {latestRelease.highlights.map((item, idx) => (
                    <View key={`rel-hl-${idx}`} style={styles.releaseBulletRow}>
                      <View style={styles.releaseBulletDot} />
                      <Text style={styles.releaseBulletText}>{item}</Text>
                    </View>
                  ))}
                </View>
              )}

              <View style={styles.divider} />

              {apkAsset && (
                <>
                  <TouchableOpacity
                    style={styles.inlineLinkRow}
                    onPress={handleDirectDownload}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.iconBox, { backgroundColor: "rgba(251, 191, 36, 0.1)" }]}>
                      <Smartphone size={15} color={colors.warning} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inlineLinkTitle}>{apkAsset.name}</Text>
                      <Text style={styles.inlineLinkSub}>
                        Direct APK download in browser{apkSize ? ` • ${apkSize}` : ""}
                      </Text>
                    </View>
                    <Download size={14} color="#a1a1aa" />
                  </TouchableOpacity>
                  <View style={styles.divider} />
                </>
              )}

              <TouchableOpacity
                style={styles.inlineLinkRow}
                onPress={handleOpenReleases}
                activeOpacity={0.75}
              >
                <View style={[styles.iconBox, { backgroundColor: "#1a1a1a" }]}>
                  <History size={15} color="#e4e4e7" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inlineLinkTitle}>GitHub Releases Page</Text>
                  <Text style={styles.inlineLinkSub}>
                    View full changelog, checksums & extension builds
                  </Text>
                </View>
                <ExternalLink size={14} color="#71717a" />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Current Version & Source Details */}
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>INSTALLED BUILD</Text>
          <View style={styles.sectionGroup}>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Current Version</Text>
              <Text style={styles.metaValue}>v{VAULTR_MOBILE_VERSION}</Text>
            </View>
            <View style={styles.groupDivider} />
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Build Number</Text>
              <Text style={styles.metaValue}>{VAULTR_BUILD_NUMBER}</Text>
            </View>
            <View style={styles.groupDivider} />
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Release Channel</Text>
              <Text style={styles.metaValue}>{VAULTR_BUILD_CHANNEL.toUpperCase()}</Text>
            </View>
            <View style={styles.groupDivider} />
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Last Checked</Text>
              <Text style={styles.metaValue}>{formatLastChecked(lastCheckedAt)}</Text>
            </View>
          </View>
        </View>

        {/* Manual Re-check button when update CTA took top slot */}
        {hasUpdate && (
          <TouchableOpacity
            style={[styles.secondaryActionBtn, isChecking && { opacity: 0.7 }]}
            onPress={handleManualCheck}
            disabled={isChecking}
            activeOpacity={0.8}
          >
            {isChecking ? (
              <ActivityIndicator size="small" color="#e4e4e7" />
            ) : (
              <RefreshCw size={14} color="#e4e4e7" />
            )}
            <Text style={styles.secondaryActionText}>
              {isChecking ? "Checking..." : "Re-check GitHub Releases"}
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#09090b",
  },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    height: 56,
    borderBottomWidth: 1,
    borderBottomColor: "#18181b",
    backgroundColor: "#09090b",
  },
  backBtn: {
    padding: 6,
    marginRight: 8,
  },
  navTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#f4f4f5",
    letterSpacing: -0.2,
  },
  headerPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  headerPillSuccess: {
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderColor: "rgba(16, 185, 129, 0.25)",
  },
  headerPillWarn: {
    backgroundColor: "rgba(245, 158, 11, 0.12)",
    borderColor: "rgba(245, 158, 11, 0.25)",
  },
  headerPillNeutral: {
    backgroundColor: "#18181b",
    borderColor: "#27272a",
  },
  headerPillText: {
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  headerPillTextSuccess: {
    color: "#10b981",
  },
  headerPillTextWarn: {
    color: "#fbbf24",
  },
  headerPillTextNeutral: {
    color: "#a1a1aa",
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 44,
  },
  heroCard: {
    backgroundColor: "#0d0d0d",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#1f1f1f",
    padding: 18,
    alignItems: "center",
  },
  heroCardSuccess: {
    borderColor: "rgba(16, 185, 129, 0.25)",
  },
  heroCardWarn: {
    borderColor: "rgba(245, 158, 11, 0.3)",
  },
  heroIllustrationWrap: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  heroGlow: {
    position: "absolute",
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  heroTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    marginBottom: 4,
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#f4f4f5",
    letterSpacing: -0.3,
    textAlign: "center",
  },
  heroSubtitle: {
    fontSize: 12,
    color: "#a1a1aa",
    textAlign: "center",
    lineHeight: 17,
    marginBottom: 16,
    paddingHorizontal: 8,
  },
  heroActions: {
    width: "100%",
    gap: 8,
  },
  primaryActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f4f4f5",
    borderRadius: 12,
    paddingVertical: 12,
    gap: 7,
  },
  primaryActionText: {
    color: "#09090b",
    fontSize: 13.5,
    fontWeight: "700",
  },
  secondaryActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#18181b",
    borderRadius: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: "#27272a",
    gap: 7,
  },
  secondaryActionText: {
    color: "#e4e4e7",
    fontSize: 13,
    fontWeight: "600",
  },
  section: {
    gap: 6,
  },
  sectionHeader: {
    fontSize: 10,
    fontWeight: "700",
    color: "#525252",
    letterSpacing: 1.1,
    marginLeft: 2,
  },
  card: {
    backgroundColor: "#0d0d0d",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#1f1f1f",
    padding: 14,
  },
  releaseHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  releaseName: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#f4f4f5",
    lineHeight: 19,
  },
  publishedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
  },
  publishedText: {
    fontSize: 11,
    color: "#71717a",
  },
  versionTagPill: {
    backgroundColor: "#18181b",
    borderWidth: 1,
    borderColor: "#27272a",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  versionTagText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#d4d4d8",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  releaseHighlights: {
    marginTop: 12,
    gap: 6,
  },
  releaseBulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  releaseBulletDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#71717a",
    marginTop: 6.5,
  },
  releaseBulletText: {
    flex: 1,
    fontSize: 12,
    color: "#a1a1aa",
    lineHeight: 17,
  },
  divider: {
    height: 1,
    backgroundColor: "#18181b",
    marginVertical: 12,
  },
  inlineLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  inlineLinkTitle: {
    fontSize: 13,
    fontWeight: "500",
    color: "#e4e4e7",
  },
  inlineLinkSub: {
    fontSize: 11,
    color: "#71717a",
    marginTop: 1,
  },
  sectionGroup: {
    backgroundColor: "#0d0d0d",
    borderWidth: 1,
    borderColor: "#1f1f1f",
    borderRadius: 12,
    overflow: "hidden",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  metaLabel: {
    fontSize: 12.5,
    color: "#a1a1aa",
  },
  metaValue: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#f4f4f5",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  groupDivider: {
    height: 1,
    backgroundColor: "#1a1a1a",
    marginLeft: 14,
  },
});
