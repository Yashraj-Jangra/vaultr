/**
 * Android System Autofill Service Bridge
 * Manages autofill credential indexing, Android system integration, and accessibility fallback.
 */

import { NativeModules, Platform } from "react-native";

const { VaultrAutofillModule } = NativeModules;

export interface AutofillDataset {
  id: string;
  name: string;
  domain?: string;
  username?: string;
  password?: string;
  urls?: string[];
  isPasskey?: boolean;
  passkeyRpId?: string;
  passkeyCredentialId?: string;
  passkeyUserHandle?: string;
  passkeyPrivateKey?: string;
  passkeySignCount?: number;
  passkeyTransports?: string[];
}

export interface AutofillStatus {
  isAutofillSupported: boolean;
  isAutofillEnabled: boolean;
  isAccessibilityEnabled: boolean;
  isCredentialManagerSupported?: boolean;
  isCredentialManagerEnabled?: boolean;
  credentialCount: number;
  passkeyCount?: number;
}

/** Check comprehensive autofill, passkey, and accessibility status on Android. */
export async function getAutofillStatus(): Promise<AutofillStatus> {
  if (Platform.OS !== "android" || !VaultrAutofillModule) {
    return {
      isAutofillSupported: false,
      isAutofillEnabled: false,
      isAccessibilityEnabled: false,
      isCredentialManagerSupported: false,
      isCredentialManagerEnabled: false,
      credentialCount: 0,
      passkeyCount: 0,
    };
  }
  try {
    const res = await VaultrAutofillModule.checkStatus();
    return {
      isAutofillSupported: !!res.isAutofillSupported,
      isAutofillEnabled: !!res.isAutofillEnabled,
      isAccessibilityEnabled: !!res.isAccessibilityEnabled,
      isCredentialManagerSupported: !!res.isCredentialManagerSupported,
      isCredentialManagerEnabled: !!res.isCredentialManagerEnabled,
      credentialCount: res.credentialCount || 0,
      passkeyCount: res.passkeyCount || 0,
    };
  } catch {
    return {
      isAutofillSupported: false,
      isAutofillEnabled: false,
      isAccessibilityEnabled: false,
      isCredentialManagerSupported: false,
      isCredentialManagerEnabled: false,
      credentialCount: 0,
      passkeyCount: 0,
    };
  }
}

/** Legacy boolean status checker for backwards compatibility. */
export async function checkAutofillStatus(): Promise<boolean> {
  const status = await getAutofillStatus();
  return status.isAutofillEnabled;
}

/** Open Android Settings screen to enable Vaultr as system Autofill Provider. */
export function openAutofillSettings(): void {
  if (Platform.OS !== "android" || !VaultrAutofillModule) return;
  try {
    VaultrAutofillModule.openSettings();
  } catch { }
}

/** Open Android Settings screen to configure Credential Manager / Passkeys provider (Android 14+). */
export function openCredentialManagerSettings(): void {
  if (Platform.OS !== "android" || !VaultrAutofillModule) return;
  try {
    if (typeof VaultrAutofillModule.openCredentialManagerSettings === "function") {
      VaultrAutofillModule.openCredentialManagerSettings();
    } else {
      VaultrAutofillModule.openSettings();
    }
  } catch {
    openAutofillSettings();
  }
}

/** Open Android Accessibility settings screen. */
export function openAccessibilitySettings(): void {
  if (Platform.OS !== "android" || !VaultrAutofillModule) return;
  try {
    VaultrAutofillModule.openAccessibilitySettings();
  } catch { }
}

/** Sync decrypted credentials with Android Autofill Service native store. */
export async function syncAutofillCredentials(
  logins: AutofillDataset[],
  timeoutMinutes: number = 5,
  ownerUserId: string = ""
): Promise<void> {
  if (Platform.OS !== "android" || !VaultrAutofillModule) return;
  try {
    const jsonString = JSON.stringify(logins);
    const count = await VaultrAutofillModule.syncCredentials(jsonString, timeoutMinutes, ownerUserId);
    console.log(`[Android Autofill] Indexed ${count} credentials into native store (timeout: ${timeoutMinutes}m).`);
  } catch (err) {
    console.error("[Android Autofill] Failed to sync credentials to native store:", err);
  }
}

/** Record user heartbeat activity while unlocked; returns false if native session already expired. */
export async function recordAutofillHeartbeat(): Promise<boolean> {
  if (Platform.OS !== "android" || !VaultrAutofillModule) return false;
  try {
    return Boolean(await VaultrAutofillModule.recordHeartbeat());
  } catch {
    return false;
  }
}

/** Invalidate active native autofill session on lock without wiping encrypted biometric credentials. */
export async function lockAutofillSession(): Promise<void> {
  if (Platform.OS !== "android" || !VaultrAutofillModule?.lockSession) return;
  try {
    await VaultrAutofillModule.lockSession();
  } catch { }
}

/** Copy sensitive value with Android EXTRA_IS_SENSITIVE flag and background AlarmManager auto-clear. */
export async function copySensitiveClipboardNative(value: string, clearSeconds: number): Promise<boolean> {
  if (Platform.OS !== "android" || !VaultrAutofillModule?.copySensitiveToClipboard) return false;
  try {
    await VaultrAutofillModule.copySensitiveToClipboard(value, clearSeconds);
    return true;
  } catch {
    return false;
  }
}

/** Clear all cached credentials from native store on vault lock or logout. Returns false if clearing failed. */
export async function clearAutofillCredentials(): Promise<boolean> {
  if (Platform.OS !== "android" || !VaultrAutofillModule) return true;
  try {
    await VaultrAutofillModule.clearCredentials();
    console.log("[Android Autofill] Cleared credentials from native store.");
    return true;
  } catch (err) {
    console.error("[Android Autofill] Failed to clear credentials:", err);
    return false;
  }
}

/** Test query matcher for diagnostics tool. */
export async function testAutofillMatch(query: string): Promise<Array<{ id: string; name: string; domain?: string; username: string }>> {
  if (Platform.OS !== "android" || !VaultrAutofillModule) return [];
  try {
    return await VaultrAutofillModule.testMatch(query);
  } catch {
    return [];
  }
}

/** Check if the app was launched specifically to authenticate an Android autofill request. */
export async function isAutofillUnlockPending(): Promise<boolean> {
  if (Platform.OS !== "android" || !VaultrAutofillModule?.isAutofillUnlockPending) return false;
  try {
    return await VaultrAutofillModule.isAutofillUnlockPending();
  } catch {
    return false;
  }
}

/** Fetch passkeys created via Android Credential Manager that are awaiting vault encryption & cloud sync. */
export async function getPendingPasskeys(ownerUserId: string = ""): Promise<AutofillDataset[]> {
  if (Platform.OS !== "android" || !VaultrAutofillModule?.getPendingPasskeys) return [];
  try {
    return await VaultrAutofillModule.getPendingPasskeys(ownerUserId);
  } catch (err) {
    console.warn("[Autofill] Failed to get pending passkeys:", err);
    return [];
  }
}

/** Acknowledge that pending passkeys have been successfully encrypted and saved to the vault. */
export async function acknowledgePendingPasskeys(ids: string[], ownerUserId: string = ""): Promise<boolean> {
  if (Platform.OS !== "android" || !VaultrAutofillModule?.acknowledgePendingPasskeys || ids.length === 0) return true;
  try {
    return await VaultrAutofillModule.acknowledgePendingPasskeys(ids, ownerUserId);
  } catch (err) {
    console.warn("[Autofill] Failed to acknowledge pending passkeys:", err);
    return false;
  }
}

/** Fetch logins captured via Android Autofill SaveInfo awaiting vault encryption & cloud sync. */
export async function getPendingLogins(ownerUserId: string = ""): Promise<AutofillDataset[]> {
  if (Platform.OS !== "android" || !VaultrAutofillModule?.getPendingLogins) return [];
  try {
    return await VaultrAutofillModule.getPendingLogins(ownerUserId);
  } catch (err) {
    console.warn("[Autofill] Failed to get pending logins:", err);
    return [];
  }
}

/** Acknowledge that pending logins have been successfully encrypted and saved to the vault. */
export async function acknowledgePendingLogins(ids: string[], ownerUserId: string = ""): Promise<boolean> {
  if (Platform.OS !== "android" || !VaultrAutofillModule?.acknowledgePendingLogins || ids.length === 0) return true;
  try {
    return await VaultrAutofillModule.acknowledgePendingLogins(ids, ownerUserId);
  } catch (err) {
    console.warn("[Autofill] Failed to acknowledge pending logins:", err);
    return false;
  }
}

export interface GeneratedNativePasskey {
  isPasskey: boolean;
  passkeyRpId: string;
  passkeyCredentialId: string;
  passkeyUserHandle: string;
  passkeyPrivateKey: string;
  passkeySignCount: number;
  passkeyTransports: string[];
  passkeyCreatedAt: string;
  username?: string;
}

/** Generate a FIDO2 P-256 passkey keypair natively on Android. */
export async function generateNativePasskey(
  rpId: string,
  userName: string
): Promise<GeneratedNativePasskey | null> {
  if (Platform.OS !== "android" || !VaultrAutofillModule?.generatePasskey) return null;
  try {
    return await VaultrAutofillModule.generatePasskey(rpId, userName);
  } catch (err) {
    console.warn("[Autofill] Failed to generate native passkey:", err);
    return null;
  }
}

const AUTOFILL_HANDOFF_GRACE_MS = 5000;
let autofillHandoffSuppressUntil = 0;

/** Consume one-shot suppression if MainActivity just backgrounded to hand off to AutofillSearchActivity. */
export async function isAutofillHandoffActive(): Promise<boolean> {
  if (Date.now() <= autofillHandoffSuppressUntil) {
    autofillHandoffSuppressUntil = 0;
    return true;
  }
  return isAutofillUnlockPending();
}

/** Finish the autofill unlock sequence, return to the autofill search sheet, and minimize Vaultr. */
export async function finishAutofillUnlock(): Promise<void> {
  if (Platform.OS !== "android" || !VaultrAutofillModule?.finishAutofillUnlock) return;
  autofillHandoffSuppressUntil = Date.now() + AUTOFILL_HANDOFF_GRACE_MS;
  try {
    await VaultrAutofillModule.finishAutofillUnlock();
  } catch (err) {
    autofillHandoffSuppressUntil = 0;
    console.warn("[Autofill] Failed to finish autofill unlock:", err);
  }
}

