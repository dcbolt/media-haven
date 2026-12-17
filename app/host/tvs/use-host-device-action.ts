"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import {
  hostDeviceActionToastMessage,
  postHostDeviceAction,
  type HostDeviceActionRequest,
} from "@/lib/host-device-action-client";

export function useHostDeviceAction() {
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async (body: HostDeviceActionRequest) => {
      setPending(true);
      try {
        const { status, data } = await postHostDeviceAction(body);
        const { kind, text } = hostDeviceActionToastMessage(status, data);
        if (kind === "success") {
          toast.success(text);
        } else {
          toast.error(text);
        }
        return { status, data };
      } catch {
        toast.error("Network error — nothing was dispatched.");
        return { status: 0, data: {} };
      } finally {
        setPending(false);
      }
    },
    []
  );

  return { run, pending };
}