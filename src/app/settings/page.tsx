"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const SETTINGS_TABS: Record<string, string> = {
  account: "/settings/account",
  security: "/settings/security",
  vault: "/settings/vault",
  data: "/settings/data",
  sessions: "/settings/sessions",
  appearance: "/settings/appearance",
};

export default function SettingsIndexPage() {
  const router = useRouter();
  useEffect(() => {
    const tabParam =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("tab")?.toLowerCase() || ""
        : "";
    router.replace(SETTINGS_TABS[tabParam] || "/settings/account");
  }, [router]);
  return null;
}
