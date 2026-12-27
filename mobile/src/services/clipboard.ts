/**
 * Mobile Clipboard Service with Automatic Security Clearing
 * Respects user's configured auto-clear timeout (30s / 60s / never).
 */

import { Platform } from "react-native";
import * as Clipboard from "expo-clipboard";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { copySensitiveClipboardNative } from "./autofill";

const CLIPBOARD_TIMEOUT_KEY = "vaultr_clipboard_clear_timeout";

let activeClearTimer: ReturnType<typeof setTimeout> | null = null;
let copySequence = 0;

/**
 * Copies text to system clipboard with native OS sensitive flag and background auto-clear
 * on Android, and ownership-verified timeout clearing on iOS / fallback platforms.
 */
export async function copyToClipboardWithAutoClear(text: string): Promise<void> {
  if (text === undefined || text === null) return;

  copySequence += 1;
  const currentSeq = copySequence;

  if (activeClearTimer) {
    clearTimeout(activeClearTimer);
    activeClearTimer = null;
  }

  let timeoutSeconds = 30;
  try {
    const rawTimeout = await AsyncStorage.getItem(CLIPBOARD_TIMEOUT_KEY);
    const parsed = Number.parseInt(rawTimeout ?? "30", 10);
    timeoutSeconds = Number.isNaN(parsed) ? 30 : parsed;
  } catch {
    timeoutSeconds = 30;
  }

  if (Platform.OS === "android") {
    const handledNatively = await copySensitiveClipboardNative(
      text,
      timeoutSeconds > 0 ? timeoutSeconds : 0
    );
    if (handledNatively) {
      return;
    }
  }

  await Clipboard.setStringAsync(text);

  if (timeoutSeconds > 0) {
    activeClearTimer = setTimeout(async () => {
      if (copySequence !== currentSeq) return;
      try {
        // Verify clipboard still holds what VaultR copied so newer external copies survive
        const currentClipboard = await Clipboard.getStringAsync();
        if (copySequence !== currentSeq) return;
        if (currentClipboard === text) {
          await Clipboard.setStringAsync("");
        }
      } catch {
        // ignore
      }
    }, timeoutSeconds * 1000);
  }
}
