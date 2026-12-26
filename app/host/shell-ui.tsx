import Link from "next/link";

/** Property drill-down panes. Overview is the editor that already lives here. */
export type DrillPane = "overview" | "signage" | "tech" | "maintenance";

const TABS: { pane: DrillPane; label: string }[] = [
  { pane: "overview", label: "Overview" },
  { pane: "signage", label: "Signage and TVs" },
  { pane: "tech", label: "Tech" },
  { pane: "maintenance", label: "Maintenance" },
];

export function parseDrillPane(value: string | undefined): DrillPane {
  if (value === "signage" || value === "tech" || value === "maintenance") {
    return value;
  }
  return "overview";
}

export function PropertyDrillTabs({
  id,
  pane,
}: {
  id: string;
  pane: DrillPane;
}) {
  return (
    <div className="hop-tabs" data-drill="property" role="tablist" aria-label="Property">
      {TABS.map((tab) => {
        const href =
          tab.pane === "overview"
            ? `/host/properties/${id}`
            : `/host/properties/${id}?pane=${tab.pane}`;
        const on = pane === tab.pane;
        return (
          <Link
            key={tab.pane}
            href={href}
            role="tab"
            aria-selected={on}
            className={on ? "on" : undefined}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}

export function LaterNote({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="hop-later" data-later="pr">
      <p className="hop-kicker">Not started</p>
      <h2>{title}</h2>
      <p>This is coming in a later PR. Nothing here was removed.</p>
      {children}
    </section>
  );
}

/** Tabs whose tools have not moved yet. Each link is the tool's home today. */
export function PropertyPaneLater({ pane }: { pane: Exclude<DrillPane, "overview"> }) {
  if (pane === "signage") {
    return (
      <LaterNote title="Signage and TVs">
        <ul>
          <li>
            <Link href="/host/signage">Signage editor</Link> in this app
          </li>
          <li>
            <Link href="/host/tvs">Screens and devices</Link> in this app
          </li>
          <li>
            <a href="https://ops.thefloridahavens.com/?signage=1">
              Office TV signage
            </a>{" "}
            on the ops board (<span className="font-mono">?signage=1</span>,
            optional <span className="font-mono">rotate</span>)
          </li>
        </ul>
      </LaterNote>
    );
  }
  if (pane === "tech") {
    return (
      <LaterNote title="Tech">
        <p>
          Pool, climate, and audio panels for this property are coming in a
          later PR. A two-way Dunes node link starts as read-only reporting;
          control waits on SECURITY and a GO.
        </p>
        <ul>
          <li>
            <Link href="/host/tvs">Screens and devices</Link> — metrics, audio,
            and read-only climate. Device commands stay off until the node
            path is enabled.
          </li>
        </ul>
      </LaterNote>
    );
  }
  return (
    <LaterNote title="Maintenance">
      <p>
        Phone-photo tasks, assigned per property and scheduled into vacant
        windows from the booking calendar, are coming in a later PR.
      </p>
      <ul>
        <li>
          <Link href="/host/turnover">Turnover checklist</Link> in this app
        </li>
        <li>
          <a href="https://havenops.vercel.app/tasks">Tasks with photos</a> in
          HavenOps
        </li>
        <li>
          <a href="https://ops.thefloridahavens.com">Maintenance, holds, and schedule</a>{" "}
          on the ops board
        </li>
      </ul>
    </LaterNote>
  );
}
