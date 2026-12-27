import { AppState, AppStateStatus } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useVaultStore } from "../store/vaultStore";
import { isAutofillHandoffActive, recordAutofillHeartbeat } from "./autofill";

const AUTO_LOCK_KEY = "vaultr_auto_lock_timeout";

let lastBackgroundTimestamp: number | null = null;
let subscription: ReturnType<typeof AppState.addEventListener> | null = null;

async function readAutoLockTimeoutMinutes(): Promise<number> {
  try {
    const timeoutMinutesStr = await AsyncStorage.getItem(AUTO_LOCK_KEY);
    const parsed = Number.parseInt(timeoutMinutesStr ?? "5", 10);
    return Number.isNaN(parsed) ? 5 : parsed;
  } catch {
    return 5;
  }
}

export function initAutoLockService(): void {
  if (subscription) return;

  subscription = AppState.addEventListener("change", async (nextAppState: AppStateStatus) => {
    if (nextAppState === "background") {
      lastBackgroundTimestamp = Date.now();
      const timeoutMinutes = await readAutoLockTimeoutMinutes();
      if (timeoutMinutes === 0 && useVaultStore.getState().isUnlocked) {
        // Skip immediate JS lock during the brief handoff back to the Android autofill picker
        if (await isAutofillHandoffActive()) {
          return;
        }
        lastBackgroundTimestamp = null;
        useVaultStore.getState().lock();
      }
    } else if (nextAppState === "active") {
      const store = useVaultStore.getState();
      if (!store.isUnlocked) {
        lastBackgroundTimestamp = null;
        return;
      }

      if (lastBackgroundTimestamp !== null) {
        const elapsedMs = Date.now() - lastBackgroundTimestamp;
        lastBackgroundTimestamp = null;

        try {
          const timeoutMinutes = await readAutoLockTimeoutMinutes();
          if (timeoutMinutes >= 0) {
            const timeoutMs = timeoutMinutes * 60 * 1000;
            if (elapsedMs >= timeoutMs) {
              console.log(`[AutoLock] App in background for ${Math.round(elapsedMs / 1000)}s >= ${timeoutMinutes}m timeout. Locking vault.`);
              store.lock();
              return;
            }
          }
        } catch (err) {
          console.error("[AutoLock] Error checking timeout:", err);
        }
      }

      if (useVaultStore.getState().isUnlocked) {
        recordAutofillHeartbeat();
      }
    }
  });
}
