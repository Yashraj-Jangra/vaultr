import { create } from "zustand";
import {
  GithubReleaseInfo,
  VAULTR_BUILD_CHANNEL,
  VAULTR_GITHUB_RELEASES_URL,
  VAULTR_MOBILE_VERSION,
  isNewerVersion,
} from "@vaultr/core";
import {
  loadUpdateCache,
  openTrustedExternalUrl,
  runMobileUpdateCheck,
  skipUpdateVersion,
  snoozeUpdatePrompt,
} from "../services/updates";

export type UpdateStatus =
  | "idle"
  | "checking"
  | "up-to-date"
  | "update-available"
  | "rate-limited"
  | "error";

interface UpdateStoreState {
  hydrated: boolean;
  status: UpdateStatus;
  latestRelease: GithubReleaseInfo | null;
  lastCheckedAt: number | null;
  dismissedVersion: string | null;
  errorMessage: string | null;
  popupVisible: boolean;

  hydrate: () => Promise<void>;
  checkForUpdates: (options?: { force?: boolean; allowPrompt?: boolean }) => Promise<void>;
  dismissForNow: () => Promise<void>;
  skipCurrentUpdate: () => Promise<void>;
  hidePopup: () => void;
  openDirectDownload: () => Promise<boolean>;
  openReleasesPage: () => Promise<boolean>;
}

export const useUpdateStore = create<UpdateStoreState>((set, get) => ({
  hydrated: false,
  status: "idle",
  latestRelease: null,
  lastCheckedAt: null,
  dismissedVersion: null,
  errorMessage: null,
  popupVisible: false,

  hydrate: async () => {
    if (get().hydrated) return;
    const cache = await loadUpdateCache();
    const cachedRelease = cache.latestRelease;
    const hasNewer = cachedRelease
      ? isNewerVersion(cachedRelease.tagName, VAULTR_MOBILE_VERSION, {
          allowPrerelease: VAULTR_BUILD_CHANNEL !== "stable",
        })
      : false;

    set({
      hydrated: true,
      latestRelease: cachedRelease,
      lastCheckedAt: cache.lastCheckedAt,
      dismissedVersion: cache.dismissedVersion,
      status: cachedRelease ? (hasNewer ? "update-available" : "up-to-date") : "idle",
    });
  },

  checkForUpdates: async (options) => {
    if (get().status === "checking") return;
    const force = Boolean(options?.force);
    const allowPrompt = options?.allowPrompt ?? !force;

    set({ status: "checking", errorMessage: null });
    const evaluated = await runMobileUpdateCheck({ force, allowPrompt });

    set((prev) => ({
      hydrated: true,
      status: evaluated.status,
      latestRelease: evaluated.release ?? prev.latestRelease,
      lastCheckedAt: evaluated.lastCheckedAt,
      dismissedVersion: evaluated.dismissedVersion,
      errorMessage: evaluated.errorMessage,
      popupVisible: evaluated.shouldShowPopup ? true : prev.popupVisible,
    }));
  },

  dismissForNow: async () => {
    set({ popupVisible: false });
    await snoozeUpdatePrompt();
  },

  skipCurrentUpdate: async () => {
    const version = get().latestRelease?.version;
    set({ popupVisible: false, dismissedVersion: version ?? get().dismissedVersion });
    if (version) {
      await skipUpdateVersion(version);
    }
  },

  hidePopup: () => {
    set({ popupVisible: false });
  },

  openDirectDownload: async () => {
    const release = get().latestRelease;
    const targetUrl = release?.apkAsset?.downloadUrl || release?.htmlUrl || VAULTR_GITHUB_RELEASES_URL;
    const opened = await openTrustedExternalUrl(targetUrl);
    if (opened && get().popupVisible) {
      set({ popupVisible: false });
      await snoozeUpdatePrompt();
    }
    return opened;
  },

  openReleasesPage: async () => {
    const release = get().latestRelease;
    const targetUrl = release?.htmlUrl || VAULTR_GITHUB_RELEASES_URL;
    const opened = await openTrustedExternalUrl(targetUrl);
    if (opened && get().popupVisible) {
      set({ popupVisible: false });
      await snoozeUpdatePrompt();
    }
    return opened;
  },
}));
