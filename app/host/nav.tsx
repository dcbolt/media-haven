"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * One admin nav for every /host page. Groups are the unified app's map.
 * Tools that already live here stay one click away (TVs, signage, turnover).
 * Previews still open /tv in a new tab — the player itself is not in this shell.
 */

const GROUPS = [
  { href: "/host", label: "HUD", exact: true },
  { href: "/host/calendar", label: "Calendar" },
  { href: "/host/properties", label: "Properties" },
  { href: "/host/tvs", label: "TVs" },
  { href: "/host/signage", label: "Signage" },
  { href: "/host/messages", label: "Messages and Alerts" },
  { href: "/host/turnover", label: "Maintenance", hint: "Turnover" },
  { href: "/host/ops", label: "Ops board", exact: true },
  { href: "/host/ops/tasks", label: "Tasks" },
  { href: "/host/ops/directory", label: "Directory" },
  { href: "/host/media", label: "Media" },
  { href: "/host/users", label: "Users" },
];

const PREVIEWS = [
  { href: "/tv", label: "TV guide" },
  { href: "/tv?preview=standby", label: "Standby" },
  { href: "/tv?preview=lastnight", label: "Farewell" },
];

function isOn(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function HostNav({ identity }: { identity: string }) {
  const pathname = usePathname() ?? "";
  return (
    <nav className="hop-nav print:hidden" aria-label="Haven Ops">
      <div className="hop-brand">
        <strong>Haven Ops</strong>
        <span>The Florida Havens</span>
      </div>
      {GROUPS.map((item) => {
        const on = isOn(pathname, item.href, item.exact);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={on ? "hop-link on" : "hop-link"}
            aria-current={on ? "page" : undefined}
          >
            {item.label}
            {item.hint ? <small>{item.hint}</small> : null}
          </Link>
        );
      })}
      <a href="/roadmap.html" className="hop-link">
        Roadmap
      </a>
      <span className="hop-preview">
        <span className="hop-kicker">Preview:</span>
        {PREVIEWS.map((item) => (
          <a key={item.href} href={item.href} target="_blank" rel="noreferrer">
            {item.label} ↗
          </a>
        ))}
      </span>
      <span className="hop-session flex flex-wrap items-center gap-1 lg:mt-auto">
        <span className="hop-who" title={`Signed in as ${identity}`}>
          ● {identity}
        </span>
        <a href="/host/logout" className="hop-signout">
          Sign out
        </a>
      </span>
    </nav>
  );
}
