import { Action, ActionPanel, Color, Icon, Keyboard, List, openExtensionPreferences } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { ReactNode, useState } from "react";
import { CliNotFoundError, Device, isCharging, lowThreshold, powerLabel, readDevices } from "./glassybattery";
import { batteryIcon, deviceIcon, levelColor } from "./icons";

type Filter = "all" | "low" | "charging";

export default function Command() {
  const [filter, setFilter] = useState<Filter>("all");
  const { data, isLoading, error, revalidate } = useCachedPromise(readDevices, [], { keepPreviousData: true });
  const devices = data ?? [];
  const low = lowThreshold();

  const shown = devices.filter((d) => {
    if (filter === "low") return d.level <= low && !isCharging(d);
    if (filter === "charging") return isCharging(d);
    return true;
  });
  const local = shown.filter((d) => !d.nearcast);
  const shared = shown.filter((d) => d.nearcast);

  const refresh = (
    <Action
      title="Refresh"
      icon={Icon.ArrowClockwise}
      shortcut={Keyboard.Shortcut.Common.Refresh}
      onAction={revalidate}
    />
  );
  const summary = devices.map((d) => `${d.name}: ${d.level}%`).join("\n");

  return (
    <List
      isLoading={isLoading}
      searchBarPlaceholder="Search devices"
      searchBarAccessory={
        <List.Dropdown tooltip="Show" value={filter} onChange={(v) => setFilter(v as Filter)}>
          <List.Dropdown.Item title="All Devices" value="all" icon={Icon.Devices} />
          <List.Dropdown.Item title={`Low Battery (≤ ${low}%)`} value="low" icon={Icon.Battery} />
          <List.Dropdown.Item title="Charging" value="charging" icon={Icon.BatteryCharging} />
        </List.Dropdown>
      }
    >
      {error ? (
        <ErrorView error={error} refresh={refresh} />
      ) : (
        <>
          {!isLoading && shown.length === 0 && (
            <List.EmptyView
              icon={Icon.Battery}
              title={filter === "all" ? "No devices yet" : filter === "low" ? "Nothing is low" : "Nothing is charging"}
              description={filter === "all" ? "GlassyBattery hasn't found any devices yet." : undefined}
              actions={<ActionPanel>{refresh}</ActionPanel>}
            />
          )}
          <List.Section title={shared.length > 0 ? "This Mac" : undefined} subtitle={sectionSubtitle(local)}>
            {local.map((d) => (
              <DeviceItem key={d.key} device={d} refresh={refresh} summary={summary} />
            ))}
          </List.Section>
          {shared.length > 0 && (
            <List.Section title="Nearcast" subtitle={sectionSubtitle(shared)}>
              {shared.map((d) => (
                <DeviceItem key={d.key} device={d} refresh={refresh} summary={summary} />
              ))}
            </List.Section>
          )}
        </>
      )}
    </List>
  );
}

function sectionSubtitle(devices: Device[]) {
  return devices.length === 1 ? "1 device" : `${devices.length} devices`;
}

function DeviceItem({ device: d, refresh, summary }: { device: Device; refresh: ReactNode; summary: string }) {
  const accessories: List.Item.Accessory[] = [];
  if (d.lowPower) accessories.push({ icon: { source: Icon.Leaf, tintColor: Color.Yellow }, tooltip: "Low Power Mode" });
  accessories.push({ icon: batteryIcon(d), tooltip: powerLabel[d.power] });
  accessories.push({ tag: { value: `${d.level}%`, color: levelColor(d.level) }, tooltip: `${d.level}%` });
  accessories.push({ date: d.updatedAt, tooltip: `Updated ${d.updatedAt.toLocaleString()}` });

  return (
    <List.Item
      icon={deviceIcon(d)}
      title={d.name}
      subtitle={d.parent ? `with ${d.parent}` : undefined}
      keywords={[d.model, d.type, d.parent].filter((k): k is string => !!k)}
      accessories={accessories}
      actions={
        <ActionPanel>
          <Action.CopyToClipboard title="Copy Battery Level" content={`${d.name}: ${d.level}%`} />
          <Action.CopyToClipboard
            title="Copy All Battery Levels"
            content={summary}
            shortcut={Keyboard.Shortcut.Common.Copy}
          />
          {refresh}
          <Action.Open
            title="Show GlassyBattery Panel"
            target="glassybattery://dropdown"
            icon={Icon.AppWindow}
            shortcut={Keyboard.Shortcut.Common.Open}
          />
          <Action title="Open Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
        </ActionPanel>
      }
    />
  );
}

function ErrorView({ error, refresh }: { error: Error; refresh: ReactNode }) {
  if (error instanceof CliNotFoundError) {
    return (
      <List.EmptyView
        icon={Icon.Download}
        title={error.configured ? "Command not found" : "GlassyBattery isn't installed"}
        description={
          error.configured
            ? `Nothing can run at ${error.configured}. Fix the path in the extension's preferences, or clear it to find GlassyBattery automatically.`
            : "Install GlassyBattery, then open it once. The extension reads its command line tool."
        }
        actions={
          <ActionPanel>
            <Action.OpenInBrowser
              title="Download GlassyBattery"
              url="https://github.com/DecKirin/GlassyBattery/releases/latest"
            />
            <Action title="Open Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
            {refresh}
          </ActionPanel>
        }
      />
    );
  }
  return (
    <List.EmptyView
      icon={{ source: Icon.Warning, tintColor: Color.Orange }}
      title="Couldn't read the batteries"
      description={error.message}
      actions={<ActionPanel>{refresh}</ActionPanel>}
    />
  );
}
