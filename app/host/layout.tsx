import localFont from "next/font/local";
import { hostIdentity } from "@/lib/host-auth";
import HostNav from "./nav";
import "./haven-ops.css";

/* Admin shell only. The guest/TV root layout keeps Montserrat. Plus Jakarta
 * Sans is the HAVEN-OPS face (dcbolt-str). Self-hosted so the build does not
 * fetch Google fonts. */
const jakarta = localFont({
  src: [
    { path: "./fonts/plus-jakarta-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/plus-jakarta-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/plus-jakarta-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/plus-jakarta-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
    { path: "./fonts/plus-jakarta-sans-latin-800-normal.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-jakarta",
  display: "swap",
});

/** Wraps every /host page. The nav renders only for an authenticated host —
 *  the login page stays chrome-free — and hides itself when printing so
 *  guest cards come out clean. */
export default async function HostLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const identity = await hostIdentity();
  return (
    <div className={`${jakarta.variable} haven-ops hop-shell`} data-shell="haven-ops">
      {identity && <HostNav identity={identity} />}
      <div className="hop-main">{children}</div>
    </div>
  );
}
