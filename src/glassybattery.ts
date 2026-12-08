import { getPreferenceValues } from "@raycast/api";
import { execFile } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { homedir } from "node:os";
import { promisify } from "node:util";

const run = promisify(execFile);

/** One device as `glassybattery --json` prints it. Only the first four fields are in every version. */
interface CliItem {
  device: string;
  level: number;
  /** "+" charging or on power, "-" on battery, "=" charging paused. */
  status: string;
  /** Minutes since the reading, as a negative number. */
  update: number;
  id?: string;
  type?: string;
  model?: string;
  symbol?: string;
  charging?: boolean;
  charged?: boolean;
  acPowered?: boolean;
  paused?: boolean;
  lowPower?: boolean;
  parent?: string;
  updatedAt?: number;
  nearcast?: boolean;
}

export type PowerState = "charging" | "charged" | "onPower" | "paused" | "onBattery";

export interface Device {
  /** Unique within one reading: the app's id when the CLI gives it, else the name. */
  key: string;
  name: string;
  level: number;
  power: PowerState;
  type?: string;
  model?: string;
  /** The SF Symbol GlassyBattery draws for the device. */
  symbol?: string;
  lowPower: boolean;
  parent?: string;
  updatedAt: Date;
  nearcast: boolean;
}

/** Where GlassyBattery puts its command: the Preferences → General install, then the app itself. */
const candidates = () => [
  "/usr/local/bin/glassybattery",
  "/opt/homebrew/bin/glassybattery",
  "/Applications/GlassyBattery.app/Contents/Resources/abt",
  `${homedir()}/Applications/GlassyBattery.app/Contents/Resources/abt`,
];

export class CliNotFoundError extends Error {
  constructor(readonly configured?: string) {
    super(configured ? `No command at ${configured}` : "GlassyBattery isn't installed");
  }
}

function isExecutable(path: string) {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function findCli(): string {
  const configured = getPreferenceValues<Preferences>().cliPath?.trim();
  if (configured) {
    const path = configured.replace(/^~(?=\/)/, homedir());
    if (isExecutable(path)) return path;
    throw new CliNotFoundError(configured);
  }
  const found = candidates().find(isExecutable);
  if (!found) throw new CliNotFoundError();
  return found;
}

function powerState(item: CliItem): PowerState {
  if (item.charging) return "charging";
  if (item.paused || item.status === "=") return "paused";
  if (item.charged) return "charged";
  if (item.acPowered) return "onPower";
  if (item.charging === undefined && item.status === "+") return "charging"; // an older CLI: "+" is all it says
  return "onBattery";
}

export function toDevice(item: CliItem, now = Date.now()): Device {
  return {
    key: item.id ? `${item.nearcast ? "nc:" : ""}${item.id}` : item.device,
    name: item.device,
    level: Math.max(0, Math.min(100, Math.round(item.level))),
    power: powerState(item),
    type: item.type,
    model: item.model,
    symbol: item.symbol,
    lowPower: item.lowPower ?? false,
    parent: item.parent,
    updatedAt: item.updatedAt ? new Date(item.updatedAt * 1000) : new Date(now + item.update * 60_000),
    nearcast: item.nearcast ?? false,
  };
}

/** Every device GlassyBattery knows, in the order it lists them. Starts GlassyBattery if it isn't running. */
export async function readDevices(): Promise<Device[]> {
  const cli = findCli();
  const args = ["--json"];
  if (getPreferenceValues<Preferences>().includeNearcast) args.push("--nearcast");
  const { stdout } = await run(cli, args, { timeout: 15_000, maxBuffer: 4 * 1024 * 1024 });
  // The CLI prints a read error before the JSON when the app has written nothing yet.
  const start = stdout.indexOf("[");
  if (start < 0) return [];
  const items = JSON.parse(stdout.slice(start)) as CliItem[];
  // Duplicate keys (a renamed device seen twice) would break the list; keep the first.
  const seen = new Set<string>();
  return items.map((item) => toDevice(item)).filter((d) => !seen.has(d.key) && seen.add(d.key));
}

export const isCharging = (d: Device) => d.power === "charging";
export const isOnBattery = (d: Device) => d.power === "onBattery";

export function lowThreshold(): number {
  return Number(getPreferenceValues<Preferences>().lowThreshold ?? "20") || 20;
}

export const powerLabel: Record<PowerState, string> = {
  charging: "Charging",
  charged: "Fully Charged",
  onPower: "On Power",
  paused: "Charging Paused",
  onBattery: "On Battery",
};
