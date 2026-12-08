import {
  Color,
  getPreferenceValues,
  Icon,
  Image,
  launchCommand,
  LaunchType,
  MenuBarExtra,
  open,
  openCommandPreferences,
} from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { CliNotFoundError, Device, isOnBattery, lowThreshold, powerLabel, readDevices } from "./glassybattery";
import { batteryIcon, deviceIcon } from "./icons";

/** The device the title shows: the one named in preferences, else the lowest one running on battery. */
function pick(devices: Device[], name?: string): Device | undefined {
  const wanted = name?.trim().toLowerCase();
  if (wanted) return devices.find((d) => d.name.toLowerCase() === wanted);
  return devices.filter(isOnBattery).sort((a, b) => a.level - b.level)[0];
}

export default function Command() {
  const { menuBarDevice, showName } = getPreferenceValues<Preferences.MenuBar>();
  const { data, isLoading, error } = useCachedPromise(readDevices, [], { keepPreviousData: true });
  const devices = data ?? [];
  const shown = pick(devices, menuBarDevice);
  const low = lowThreshold();

  let icon: Image.ImageLike = Icon.Battery;
  let title: string | undefined;
  let tooltip = "GlassyBattery";
  if (shown) {
    icon = batteryIcon(shown);
    // Only the alarming state gets colour in the menu bar; everything else stays monochrome.
    if (shown.power === "onBattery" && shown.level > low) icon = Icon.Battery;
    title = showName ? `${shown.name} ${shown.level}%` : `${shown.level}%`;
    tooltip = `${shown.name}: ${shown.level}%, ${powerLabel[shown.power].toLowerCase()}`;
  } else if (error) {
    icon = { source: Icon.BatteryDisabled, tintColor: Color.SecondaryText };
    tooltip = error.message;
  }

  const lowDevices = devices.filter((d) => isOnBattery(d) && d.level <= low);
  const others = devices.filter((d) => !lowDevices.includes(d));
  const openList = () => launchCommand({ name: "devices", type: LaunchType.UserInitiated });

  return (
    <MenuBarExtra icon={icon} title={title} tooltip={tooltip} isLoading={isLoading}>
      {error && (
        <MenuBarExtra.Item
          title={error instanceof CliNotFoundError ? "GlassyBattery isn't installed" : "Couldn't read the batteries"}
          icon={Icon.Warning}
          onAction={() => open("https://github.com/DecKirin/GlassyBattery/releases/latest")}
        />
      )}
      {menuBarDevice?.trim() && !shown && devices.length > 0 && (
        <MenuBarExtra.Item title={`No device named “${menuBarDevice.trim()}”`} icon={Icon.QuestionMark} />
      )}
      {lowDevices.length > 0 && (
        <MenuBarExtra.Section title={`Low Battery (≤ ${low}%)`}>
          {lowDevices.map((d) => (
            <DeviceItem key={d.key} device={d} onAction={openList} />
          ))}
        </MenuBarExtra.Section>
      )}
      <MenuBarExtra.Section title={lowDevices.length > 0 ? "Devices" : undefined}>
        {others.map((d) => (
          <DeviceItem key={d.key} device={d} onAction={openList} />
        ))}
      </MenuBarExtra.Section>
      <MenuBarExtra.Section>
        <MenuBarExtra.Item
          title="Show GlassyBattery Panel"
          icon={Icon.AppWindow}
          onAction={() => open("glassybattery://dropdown")}
        />
        <MenuBarExtra.Item title="Configure Command…" icon={Icon.Gear} onAction={openCommandPreferences} />
      </MenuBarExtra.Section>
    </MenuBarExtra>
  );
}

function DeviceItem({ device: d, onAction }: { device: Device; onAction: () => void }) {
  const state = d.power === "onBattery" ? "" : ` · ${powerLabel[d.power]}`;
  return (
    <MenuBarExtra.Item
      icon={deviceIcon(d)}
      title={d.name}
      subtitle={`${d.level}%${state}`}
      tooltip={d.parent ? `With ${d.parent}` : undefined}
      onAction={onAction}
    />
  );
}
