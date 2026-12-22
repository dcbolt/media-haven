import { NextRequest, NextResponse } from "next/server";
import { hostIdentity, isHostAuthenticated } from "@/lib/host-auth";
import { runHostDeviceActionRoute } from "@/lib/host-device-action-route";
import {
  hostDeviceFleetFromTvRows,
  type HostDeviceFleetContext,
} from "@/lib/host-device-action-context";
import { dunesSonosFleetAllowlist } from "@/lib/sonos-fleet";
import { listTvDevices } from "@/lib/tv";
import {
  loadFleetNowPlayingContext,
  summarizeNowPlaying,
} from "@/lib/tv-now-playing";
import { pickActiveCampaign } from "@/lib/campaigns";

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

async function loadFleetContext(): Promise<{
  fleet: HostDeviceFleetContext;
  nowPlayingByDevice: Awaited<
    ReturnType<typeof buildNowPlayingMap>
  >;
}> {
  const devices = await listTvDevices();
  const fleet = hostDeviceFleetFromTvRows(devices, dunesSonosFleetAllowlist());
  const nowPlayingByDevice = await buildNowPlayingMap(devices);
  return { fleet, nowPlayingByDevice };
}

async function buildNowPlayingMap(
  devices: Awaited<ReturnType<typeof listTvDevices>>
) {
  const contentPropertyIds = [
    ...new Set(
      devices
        .map((d) => d.joined_property_id || d.property_id)
        .filter((id): id is string => Boolean(id))
    ),
  ];
  const { byProperty, takeover, campaigns } = await loadFleetNowPlayingContext(
    contentPropertyIds
  );
  const nowPlayingByDevice = new Map();
  for (const tv of devices) {
    if (!tv.property_id) {
      nowPlayingByDevice.set(
        tv.id,
        summarizeNowPlaying({
          occupied: null,
          settings: null,
          takeover: null,
        })
      );
      continue;
    }
    const contentPid = tv.joined_property_id || tv.property_id;
    const pack = byProperty.get(contentPid);
    nowPlayingByDevice.set(
      tv.id,
      summarizeNowPlaying({
        occupied: tv.occupied,
        settings: pack?.settings ?? null,
        takeover,
        campaign: pickActiveCampaign(campaigns, contentPid),
      })
    );
  }
  return nowPlayingByDevice;
}

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  const rawBytes = new TextEncoder().encode(await req.text());
  const authed = await isHostAuthenticated();
  const actor = authed ? await hostIdentity() : null;
  const { fleet, nowPlayingByDevice } = await loadFleetContext();

  const result = await runHostDeviceActionRoute({
    ip,
    contentLength: req.headers.get("content-length"),
    rawBytes,
    authenticated: authed,
    actor,
    fleet,
    nowPlayingByDevice,
  });

  return NextResponse.json(result.body, {
    status: result.status,
    headers: result.headers,
  });
}