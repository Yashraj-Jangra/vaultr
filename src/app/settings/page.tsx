"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const SETTINGS_TABS = new Map<string, string>([
  ["account", "/settings/account"],
  ["security", "/settings/security"],
  ["data", "/settings/data"],
  ["about", "/settings/about"],
  ["support", "/settings/support"],
]);

export default function SettingsIndexPage() {
  const router = useRouter();
  useEffect(() => {
    const tabParam =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("tab")?.toLowerCase() || ""
        : "";
    router.replace(SETTINGS_TABS.get(tabParam) || "/settings/account");
  }, [router]);
  return null;
}
