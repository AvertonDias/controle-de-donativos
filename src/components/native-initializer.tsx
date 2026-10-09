"use client";

import { useEffect } from "react";
import { initializeNativeAndroidFeatures, isNativeApp } from "@/lib/capacitor-adapter";

export function NativeInitializer() {
  useEffect(() => {
    if (isNativeApp()) {
      initializeNativeAndroidFeatures();
    }
  }, []);

  return null;
}
