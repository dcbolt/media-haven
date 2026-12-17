"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

/** Root-mounted toast host — brand surfaces use existing host/TV palette. */
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      richColors
      closeButton
      position="top-center"
      toastOptions={{
        classNames: {
          toast:
            "font-sans border border-sand-300 bg-white text-ocean-900 shadow-md",
          title: "font-semibold text-ocean-900",
          description: "text-ocean-900/70",
          success: "border-seafoam-500/40",
          error: "border-red-200",
        },
      }}
      {...props}
    />
  );
}