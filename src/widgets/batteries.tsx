import { Action, ActionPanel, Color, getPreferenceValues, Icon, launchCommand, LaunchType, Widget } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useEffect } from "react";
import { Gauge, toGauges } from "../gauges";
import { CliNotFoundError, powerLabel, readDevices } from "../glassybattery";
import { deviceIcon, levelColor } from "../icons";

/** While the card is shown it stays running, so it re-reads on its own; hidden, the manifest interval takes over. */
const VISIBLE_REFRESH_MS = 60_000;
/** Readings older than this fade, like an AirPod last seen in its case this morning. */
const STALE_AFTER_MS = 30 * 60_000;

type Style = "rows" | "tiles" | "ring" | "dial";

function ago(ms: number): string {
  const minutes = Math.round((Date.now() - ms) / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/** "Xiding’s AirPods Pro" → "AirPods Pro": the owner is the same on every row, so it only costs width. */
function shorten(name: string): string {
  const short = name.replace(/^[^\s'’]+['’]s\s+/u, "").trim();
  return short.length > 0 ? short : name;
}

/** Narrow cards show the first items only, so the ones that need attention come first by default. */
function order(gauges: Gauge[], how: string | undefined): Gauge[] {
  if (how === "glassybattery") return gauges;
  const rank = ({ lead }: Gauge) => (lead.power === "onBattery" ? lead.level : 100 + lead.level);
  return [...gauges].sort((a, b) => rank(a) - rank(b));
}

/** Everything a card shows about one gauge, whichever template draws it. */
interface Row {
  key: string;
  title: string;
  level: number;
  color: Color;
  charging: boolean;
  icon: Icon;
  /** AirPods' parts, else the power state when it isn't on battery. */
  detail?: string;
  stale: boolean;
  age: string;
  tooltip: string;
  copy: string;
}

function toRow(g: Gauge, short: boolean): Row {
  const d = g.lead;
  const newest = Math.max(...g.members.map((m) => m.updatedAt.getTime()));
  const state = d.power === "onBattery" ? undefined : powerLabel[d.power];
  return {
    key: g.key,
    title: short ? shorten(g.title) : g.title,
    level: d.level,
    color: d.power === "onBattery" ? levelColor(d.level) : Color.Green,
    charging: g.members.some((m) => m.power === "charging"),
    icon: deviceIcon(d),
    detail: g.parts ?? state,
    stale: Date.now() - newest > STALE_AFTER_MS,
    age: ago(newest),
    tooltip: [g.title, g.parts, state, !g.parts && d.parent && `with ${d.parent}`, `read ${ago(newest)}`]
      .filter(Boolean)
      .join(" · "),
    copy: g.parts ? `${g.title}: ${g.parts}` : `${g.title}: ${d.level}%`,
  };
}

const openList = () => launchCommand({ name: "devices", type: LaunchType.UserInitiated });

function itemActions(row: Row) {
  return (
    <ActionPanel>
      <Action title="Show Device Batteries" icon={Icon.List} onAction={openList} />
      <Action.CopyToClipboard title="Copy Battery Level" content={row.copy} />
    </ActionPanel>
  );
}

export default function Batteries() {
  // "style" was "variant" when rings were the only style; the new name starts everyone on the compact list.
  const { order: how, style: chosen, shortNames } = getPreferenceValues<Preferences.Widgets.Batteries>();
  const style: Style = (["rows", "tiles", "ring", "dial"] as const).find((s) => s === chosen) ?? "rows";
  const { data, isLoading, error, revalidate } = useCachedPromise(readDevices, [], { keepPreviousData: true });

  useEffect(() => {
    const timer = setInterval(revalidate, VISIBLE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [revalidate]);

  const rows = order(toGauges(data ?? []), how).map((g) => toRow(g, shortNames ?? true));
  const empty = rows.length === 0 && <EmptyState error={error} isLoading={isLoading} />;
  const missing = error instanceof CliNotFoundError && !error.configured;
  const actions = (
    <ActionPanel>
      {/* Installing takes longer than a widget action may run, so the list command does it. */}
      <Action
        title={missing ? "Install GlassyBattery…" : "Show Device Batteries"}
        icon={missing ? Icon.Download : Icon.List}
        onAction={openList}
      />
      <Action.Open title="Show GlassyBattery Panel" target="glassybattery://dropdown" icon={Icon.AppWindow} />
      <Action title="Refresh" icon={Icon.ArrowClockwise} onAction={revalidate} />
    </ActionPanel>
  );

  if (style === "ring" || style === "dial") {
    return (
      <Widget.Gauges isLoading={isLoading} variant={style} actions={actions}>
        {empty}
        {rows.map((r) => (
          <Widget.Gauges.Item
            key={r.key}
            id={r.key}
            title={r.title}
            subtitle={r.detail}
            value={`${r.level}%`}
            fraction={r.level / 100}
            icon={r.icon}
            color={r.color}
            isStale={r.stale}
            tooltip={r.tooltip}
            actions={itemActions(r)}
          />
        ))}
      </Widget.Gauges>
    );
  }

  // The dense layout: a line per device, up to three columns across, the level at the end in its color.
  return (
    <Widget.List isLoading={isLoading} layout={style} actions={actions}>
      {empty}
      {rows.map((r) => {
        const faded = r.stale ? Color.SecondaryText : undefined;
        const detail = r.stale ? [r.detail, r.age].filter(Boolean).join(" · ") : r.detail;
        return (
          <Widget.List.Item
            key={r.key}
            id={r.key}
            title={r.title}
            subtitle={detail ? { value: detail, color: Color.SecondaryText } : undefined}
            icon={{ value: { source: r.icon, tintColor: faded ?? r.color }, tooltip: r.tooltip }}
            accessories={[
              ...(r.charging ? [{ icon: { source: Icon.Bolt, tintColor: Color.Green }, tooltip: "Charging" }] : []),
              { text: { value: `${r.level}%`, color: faded ?? r.color }, tooltip: r.tooltip },
            ]}
            actions={itemActions(r)}
          />
        );
      })}
    </Widget.List>
  );
}

function EmptyState({ error, isLoading }: { error?: Error; isLoading: boolean }) {
  if (error instanceof CliNotFoundError) {
    return (
      <Widget.EmptyState
        title={error.configured ? "Command not found" : "GlassyBattery isn't installed"}
        subtitle={error.configured ? `Nothing can run at ${error.configured}` : "Click to install it"}
      />
    );
  }
  if (error) return <Widget.EmptyState title="Couldn't read the batteries" subtitle={error.message} />;
  return <Widget.EmptyState title={isLoading ? "Reading batteries…" : "No devices yet"} />;
}
