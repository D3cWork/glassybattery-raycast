import { Action, ActionPanel, Color, getPreferenceValues, Icon, launchCommand, LaunchType, Widget } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useEffect } from "react";
import { CliNotFoundError, Device, powerLabel, readDevices } from "../glassybattery";
import { deviceIcon, levelColor } from "../icons";

/** While the card is shown it stays running, so it re-reads on its own; hidden, the manifest interval takes over. */
const VISIBLE_REFRESH_MS = 60_000;
/** Readings older than this fade, like an AirPod last seen in its case this morning. */
const STALE_AFTER_MS = 30 * 60_000;

function ago(date: Date): string {
  const minutes = Math.round((Date.now() - date.getTime()) / 60_000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/** Narrow cards show one gauge a page, so the ones that need attention come first by default. */
function order(devices: Device[], how: string | undefined): Device[] {
  if (how === "glassybattery") return devices;
  const rank = (d: Device) => (d.power === "onBattery" ? d.level : 100 + d.level);
  return [...devices].sort((a, b) => rank(a) - rank(b));
}

const openList = () => launchCommand({ name: "devices", type: LaunchType.UserInitiated });

export default function Batteries() {
  const { order: how, variant } = getPreferenceValues<Preferences.Widgets.Batteries>();
  const { data, isLoading, error, revalidate } = useCachedPromise(readDevices, [], { keepPreviousData: true });

  useEffect(() => {
    const timer = setInterval(revalidate, VISIBLE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [revalidate]);

  const devices = order(data ?? [], how);
  const actions = (
    <ActionPanel>
      <Action title="Show Device Batteries" icon={Icon.List} onAction={openList} />
      <Action.Open title="Show GlassyBattery Panel" target="glassybattery://dropdown" icon={Icon.AppWindow} />
      <Action title="Refresh" icon={Icon.ArrowClockwise} onAction={revalidate} />
    </ActionPanel>
  );

  return (
    <Widget.Gauges isLoading={isLoading} variant={variant === "dial" ? "dial" : "ring"} actions={actions}>
      {devices.length === 0 && <EmptyState error={error} isLoading={isLoading} />}
      {devices.map((d) => {
        const stale = Date.now() - d.updatedAt.getTime() > STALE_AFTER_MS;
        const state = d.power === "onBattery" ? undefined : powerLabel[d.power];
        return (
          <Widget.Gauges.Item
            key={d.key}
            id={d.key}
            title={d.name}
            subtitle={state}
            value={`${d.level}%`}
            fraction={d.level / 100}
            icon={deviceIcon(d)}
            color={d.power === "onBattery" ? levelColor(d.level) : Color.Green}
            isStale={stale}
            tooltip={[d.name, state, d.parent && `with ${d.parent}`, stale && `read ${ago(d.updatedAt)}`]
              .filter(Boolean)
              .join(" · ")}
            actions={
              <ActionPanel>
                <Action title="Show Device Batteries" icon={Icon.List} onAction={openList} />
                <Action.CopyToClipboard title="Copy Battery Level" content={`${d.name}: ${d.level}%`} />
              </ActionPanel>
            }
          />
        );
      })}
    </Widget.Gauges>
  );
}

function EmptyState({ error, isLoading }: { error?: Error; isLoading: boolean }) {
  if (error instanceof CliNotFoundError) {
    return (
      <Widget.EmptyState
        title={error.configured ? "Command not found" : "GlassyBattery isn't installed"}
        subtitle={
          error.configured ? `Nothing can run at ${error.configured}` : "Install GlassyBattery and open it once"
        }
      />
    );
  }
  if (error) return <Widget.EmptyState title="Couldn't read the batteries" subtitle={error.message} />;
  return <Widget.EmptyState title={isLoading ? "Reading batteries…" : "No devices yet"} />;
}
