import {
  DUNES_SONOS_FLEET,
  DUNES_SONOS_FLEET_PROXY_ID,
} from "@/data/sonos-dunes-fleet";
import {
  buildSonosFleetAllowlist,
  type SonosFleetRegistry,
} from "@/lib/sonos-fleet-registry";

export const DUNES_SONOS_REGISTRY: SonosFleetRegistry = {
  entries: DUNES_SONOS_FLEET,
  proxyId: DUNES_SONOS_FLEET_PROXY_ID,
};

export function dunesSonosFleetAllowlist() {
  return buildSonosFleetAllowlist(DUNES_SONOS_REGISTRY);
}