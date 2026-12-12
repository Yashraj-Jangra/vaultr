import React, { useEffect, useRef } from "react";
import { AppState, AppStateStatus } from "react-native";
import { NavigationContainer, DarkTheme, useNavigationContainerRef } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import { RootStackParamList } from "./types";
import { useVaultStore } from "../store/vaultStore";
import { useUpdateStore } from "../store/updateStore";

import { AuthScreen } from "../screens/AuthScreen";
import { UnlockScreen } from "../screens/UnlockScreen";
import { MainTabs } from "./MainTabs";
import { ItemDetailScreen } from "../screens/ItemDetailScreen";
import { ItemFormScreen } from "../screens/ItemFormScreen";
import { AccountSettingsScreen } from "../screens/settings/AccountSettingsScreen";
import { SecuritySettingsScreen } from "../screens/settings/SecuritySettingsScreen";
import { SessionsScreen } from "../screens/settings/SessionsScreen";
import { DataScreen } from "../screens/settings/DataScreen";
import { FolderManagerScreen } from "../screens/settings/FolderManagerScreen";
import { AutofillSettingsScreen } from "../screens/settings/AutofillSettingsScreen";
import { AppUpdatesScreen } from "../screens/settings/AppUpdatesScreen";
import { TrashScreen } from "../screens/TrashScreen";
import { VaultFilteredScreen } from "../screens/VaultFilteredScreen";
import { UpdateAvailableModal } from "../components/UpdateAvailableModal";
import { colors } from "../theme/colors";
import { getItemTransitionConfig, getFolderTransitionConfig } from "./itemTransitions";

const Stack = createStackNavigator<RootStackParamList>();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
  },
};

export function RootNavigator() {
  const { isAuthenticated, isUnlocked, initSession } = useVaultStore();
  const { checkForUpdates, hidePopup } = useUpdateStore();
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    initSession();
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !isUnlocked) {
      hidePopup();
      return;
    }

    // Trigger post-unlock release check after initial vault view settles
    const timer = setTimeout(() => {
      const currentRoute = navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined;
      const allowPrompt = currentRoute !== "ItemForm" && currentRoute !== "AppUpdates";
      checkForUpdates({ force: false, allowPrompt });
    }, 800);

    const sub = AppState.addEventListener("change", (nextState) => {
      const wasBackground = appStateRef.current !== "active";
      appStateRef.current = nextState;
      if (wasBackground && nextState === "active" && isAuthenticated && isUnlocked) {
        const currentRoute = navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined;
        const allowPrompt = currentRoute !== "ItemForm" && currentRoute !== "AppUpdates";
        checkForUpdates({ force: false, allowPrompt });
      }
    });

    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [isAuthenticated, isUnlocked]);

  const itemTransitionOptions = getItemTransitionConfig();
  const folderTransitionOptions = getFolderTransitionConfig();

  return (
    <>
      <NavigationContainer ref={navigationRef} theme={navTheme}>
        <Stack.Navigator
          screenOptions={{
            headerShown: false,
            cardStyle: { backgroundColor: "transparent" },
            gestureEnabled: true,
            gestureDirection: "horizontal",
            gestureResponseDistance: 135,
            gestureVelocityImpact: 0.35,
            detachPreviousScreen: false,
          }}
        >
          {!isAuthenticated ? (
            <Stack.Screen name="Auth" component={AuthScreen} />
          ) : !isUnlocked ? (
            <Stack.Screen name="Unlock" component={UnlockScreen} />
          ) : (
            <>
              {/* MainTabs is the background (previous) screen — no custom interpolator */}
              <Stack.Screen
                name="MainTabs"
                component={MainTabs}
              />
              <Stack.Screen
                name="ItemDetail"
                component={ItemDetailScreen}
                options={{ ...itemTransitionOptions, gestureEnabled: false }}
              />
              <Stack.Screen
                name="ItemForm"
                component={ItemFormScreen}
                options={{ ...itemTransitionOptions, gestureEnabled: false }}
              />
              <Stack.Screen name="AccountSettings" component={AccountSettingsScreen} />
              <Stack.Screen name="SecuritySettings" component={SecuritySettingsScreen} />
              <Stack.Screen name="Sessions" component={SessionsScreen} />
              <Stack.Screen name="DataSettings" component={DataScreen} />
              <Stack.Screen
                name="FolderManager"
                component={FolderManagerScreen}
                options={{ ...folderTransitionOptions, gestureEnabled: false }}
              />
              <Stack.Screen name="AutofillSettings" component={AutofillSettingsScreen} />
              <Stack.Screen name="AppUpdates" component={AppUpdatesScreen} />
              <Stack.Screen name="Trash" component={TrashScreen} />
              <Stack.Screen
                name="VaultFiltered"
                component={VaultFilteredScreen}
                options={{ ...folderTransitionOptions, gestureEnabled: false }}
              />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
      {isAuthenticated && isUnlocked && <UpdateAvailableModal />}
    </>
  );
}
