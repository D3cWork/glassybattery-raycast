import {
  Action,
  ActionPanel,
  Color,
  Icon,
  Keyboard,
  List,
  open,
  openExtensionPreferences,
  showToast,
  Toast,
} from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { existsSync } from "node:fs";
import { ReactNode, useState } from "react";
import { CliNotFoundError, Device, findCli, isCharging, lowThreshold, powerLabel, readDevices } from "./glassybattery";
import { CLI_LINK, InstallMode, installGlassyBattery, linkCommand, RELEASES_URL } from "./install";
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
        <ErrorView error={error} refresh={refresh} revalidate={revalidate} />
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
          {!existsSync(CLI_LINK) && (
            <Action title="Add Glassybattery Command to Terminal" icon={Icon.Terminal} onAction={addCommand} />
          )}
          <Action title="Open Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
        </ActionPanel>
      }
    />
  );
}

/** Links /usr/local/bin/glassybattery to the copy inside the app, after an administrator's password. */
async function addCommand() {
  const app = findCli().replace(/\/Contents\/Resources\/abt$/, "");
  if (!app.endsWith(".app")) {
    await showToast({ style: Toast.Style.Success, title: "The glassybattery command is already installed" });
    return;
  }
  const linked = await linkCommand(app);
  await showToast(
    linked
      ? { style: Toast.Style.Success, title: "Added glassybattery", message: `Run it in your terminal: ${CLI_LINK}` }
      : { style: Toast.Style.Failure, title: "The glassybattery command wasn't added" },
  );
}

const installedMessage: Record<InstallMode, string> = {
  app: "It's in your menu bar.",
  cli: "It runs in the background, with no Dock or menu bar icon. Open it again from Applications for its settings.",
};

/** Installs GlassyBattery, showing each step in a toast, and refreshes the list once it's running. */
async function install(mode: InstallMode, revalidate: () => void) {
  const toast = await showToast({ style: Toast.Style.Animated, title: "Installing GlassyBattery…" });
  try {
    const result = await installGlassyBattery({ mode, progress: (text) => (toast.title = text) });
    toast.style = Toast.Style.Success;
    toast.title = `GlassyBattery ${result.version} installed`;
    toast.message =
      mode === "cli" && result.linked === false
        ? `${installedMessage.cli} The glassybattery command wasn't added; the extension doesn't need it.`
        : installedMessage[mode];
    // A freshly started app has only just begun looking for devices: read again as it finds them.
    for (const delay of [2_000, 8_000, 20_000]) setTimeout(revalidate, delay);
  } catch (e) {
    toast.style = Toast.Style.Failure;
    toast.title = "Couldn't install GlassyBattery";
    toast.message = e instanceof Error ? e.message : String(e);
    toast.primaryAction = { title: "Download from GitHub", onAction: () => open(RELEASES_URL) };
  }
}

function ErrorView({ error, refresh, revalidate }: { error: Error; refresh: ReactNode; revalidate: () => void }) {
  if (error instanceof CliNotFoundError) {
    return (
      <List.EmptyView
        icon={Icon.Download}
        title={error.configured ? "Command not found" : "GlassyBattery isn't installed"}
        description={
          error.configured
            ? `Nothing can run at ${error.configured}. Fix the path in the extension's preferences, or clear it to find GlassyBattery automatically.`
            : "The extension reads the batteries GlassyBattery finds. Install the app, or only its command line: the same app running in the background, with no Dock or menu bar icon."
        }
        actions={
          <ActionPanel>
            {!error.configured && (
              <>
                <Action
                  title="Install GlassyBattery"
                  icon={Icon.Download}
                  onAction={() => install("app", revalidate)}
                />
                <Action
                  title="Install Command Line Only"
                  icon={Icon.Terminal}
                  onAction={() => install("cli", revalidate)}
                />
              </>
            )}
            <Action.OpenInBrowser title="Download from GitHub" url={RELEASES_URL} />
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
