import { createHash, timingSafeEqual } from "crypto";

/**
 * On-site agent bearer (fh-agent-dunes outbound poll + POST /api/tv/power).
 * Env NODE_AGENT_TOKEN_SHA256 = lowercase hex SHA-256 of the shared token.
 * Plaintext token never stored in repo — only on the node and in Vercel env.
 */
let pinSha256: string | null | undefined;

export function pinNodeAgentTokenSha256ForTests(sha256Hex: string | null): void {
  pinSha256 = sha256Hex;
}

function configuredSha256(): string {
  if (pinSha256 !== undefined) {
    return (pinSha256 ?? "").trim().toLowerCase();
  }
  return (process.env.NODE_AGENT_TOKEN_SHA256 ?? "").trim().toLowerCase();
}

export function isNodeAgentAuthConfigured(): boolean {
  const want = configuredSha256();
  return Boolean(want && /^[0-9a-f]{64}$/.test(want));
}

export function verifyNodeAgentBearer(
  authorizationHeader: string | null | undefined
): boolean {
  const want = configuredSha256();
  if (!want || !/^[0-9a-f]{64}$/.test(want)) return false;
  const tok = (authorizationHeader ?? "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  if (!tok) return false;
  const got = createHash("sha256").update(tok).digest("hex");
  if (got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}