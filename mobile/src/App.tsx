import "react-native-get-random-values";

import { registerRootComponent } from "expo";
import React, { useEffect } from "react";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { RootNavigator } from "./navigation/RootNavigator";
import { initAutoLockService } from "./services/autoLock";
import { setCustomPbkdf2 } from "@vaultr/core";
import { useVaultStore } from "./store/vaultStore";
import { CustomAlertOverlay } from "./components/CustomAlertOverlay";

// Complete any pending web browser auth sessions on app launch / redirect
WebBrowser.maybeCompleteAuthSession();

// Inject native C++ OpenSSL PBKDF2 engine into @vaultr/core if available (Custom Dev Client / Prod).
// In Expo Go, this gracefully falls back to the pure JS implementation (which takes ~3.5s).
try {
  const QuickCryptoModule = require("react-native-quick-crypto");
  const QuickCrypto = QuickCryptoModule.default || QuickCryptoModule;
  if (QuickCrypto && QuickCrypto.pbkdf2) {
    setCustomPbkdf2(async (password: string, salt: string, iterations = 100000) => {
      return new Promise<Uint8Array>((resolve, reject) => {
        QuickCrypto.pbkdf2(password, salt, iterations, 32, "sha256", (err: any, derivedKey: any) => {
          if (err) reject(err);
          else resolve(new Uint8Array(derivedKey));
        });
      });
    });
  }
  if (QuickCrypto?.webcrypto?.subtle && typeof globalThis !== "undefined") {
    if (!globalThis.crypto) {
      (globalThis as any).crypto = {};
    }
    if (!(globalThis.crypto as any).subtle) {
      (globalThis.crypto as any).subtle = QuickCrypto.webcrypto.subtle;
    }
  }
} catch (e) {
  console.log("[Crypto] Native crypto not available in Expo Go. Falling back to JS PBKDF2Async.");
}

import { GestureHandlerRootView } from "react-native-gesture-handler";

export default function App() {
  useEffect(() => {
    initAutoLockService();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider style={{ flex: 1, backgroundColor: "#09090b" }}>
        <RootNavigator />
        <CustomAlertOverlay />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

registerRootComponent(App);
