import { Color, Icon, Image } from "@raycast/api";
import { Device, lowThreshold } from "./glassybattery";

/**
 * Raycast's closest icon to the one GlassyBattery draws. The CLI names that as an SF Symbol
 * (`symbol`); older CLIs don't, so the device's type and then its name stand in.
 */
export function deviceIcon(d: Device): Icon {
  const hint = `${d.symbol ?? ""} ${d.type ?? ""} ${d.symbol || d.type ? "" : d.name}`.toLowerCase();
  const has = (...words: string[]) => words.some((w) => hint.includes(w));

  if (has("airpodsmax", "beats.headphones", "headphones", "headset")) return Icon.Headphones;
  if (has("airpod", "beats", "earbud", "ap_case", "ap_pod")) return Icon.Airpods;
  if (has("watch")) return Icon.WristWatch;
  if (has("iphone", "ipad", "ipod", "mobilephone")) return Icon.Mobile;
  if (has("visionpro", "realitydevice", "vision pro")) return Icon.Glasses;
  if (has("keyboard")) return Icon.Keyboard;
  if (has("mouse", "trackpad")) return Icon.Mouse;
  if (has("gamecontroller", "gamepad", "controller")) return Icon.GameController;
  if (has("speaker")) return Icon.Speaker;
  if (has("pencil")) return Icon.Pencil;
  if (has("wifi", "router")) return Icon.Wifi;
  if (has("mac", "laptop", "imac")) return Icon.Monitor;
  if (has("bluetooth", "general_bt")) return Icon.Bluetooth;
  if (has("cube", "generic")) return Icon.Box;
  return Icon.Battery;
}

/** Red when low, orange below half, green above — the bands GlassyBattery's capsules use. */
export function levelColor(level: number): Color {
  if (level <= lowThreshold()) return Color.Red;
  if (level <= 50) return Color.Orange;
  return Color.Green;
}

/** A battery glyph for the device's power state, tinted by level while it runs on battery. */
export function batteryIcon(d: Device): Image.ImageLike {
  switch (d.power) {
    case "charging":
      return { source: Icon.BatteryCharging, tintColor: Color.Green };
    case "charged":
    case "onPower":
      return { source: Icon.Plug, tintColor: Color.Green };
    case "paused":
      return { source: Icon.Pause, tintColor: Color.Orange };
    case "onBattery":
      return { source: Icon.Battery, tintColor: levelColor(d.level) };
  }
}
