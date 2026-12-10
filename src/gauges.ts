import { Device } from "./glassybattery";

/**
 * One gauge on the widget: a device, or a set of AirPods (both buds and their case) as one.
 *
 * GlassyBattery lists each bud and the case as devices of their own. On a narrow card, which shows one
 * gauge a page and four pages at most, three gauges for one pair of AirPods pushed a bud off the card,
 * and two identical AirPods icons couldn't say which side was which.
 */
export interface Gauge {
  key: string;
  title: string;
  /** The device whose level, power state and icon the gauge shows: for AirPods, the lowest part. */
  lead: Device;
  /** "L 16% · R 80% · Case 75%" for AirPods. */
  parts?: string;
  members: Device[];
}

const PART_TYPES: Record<string, { label: string; rank: number }> = {
  ap_pod_left: { label: "L", rank: 0 },
  ap_pod_right: { label: "R", rank: 1 },
  ap_pod_all: { label: "Buds", rank: 2 },
  ap_case: { label: "Case", rank: 3 },
};

const isBud = (d: Device) => d.type !== undefined && d.type.startsWith("ap_pod");

/** What the members' names have in common — "Xiding’s AirPods Pro" — whatever language names the case. */
function sharedName(names: string[]): string {
  let prefix = names[0];
  for (const name of names.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < name.length && prefix[i] === name[i]) i++;
    prefix = prefix.slice(0, i);
  }
  return prefix.replace(/[\s(（[-]+$/u, "").trim();
}

export function toGauges(devices: Device[]): Gauge[] {
  // A bud's parent is its case's name; the case is grouped under its own name.
  const groupOf = (d: Device) => {
    if (!d.type || !(d.type in PART_TYPES)) return undefined;
    return `${d.nearcast ? "nc:" : ""}${isBud(d) ? (d.parent ?? d.name) : d.name}`;
  };
  const groups = new Map<string, Device[]>();
  for (const d of devices) {
    const g = groupOf(d);
    if (g) groups.set(g, [...(groups.get(g) ?? []), d]);
  }

  const gauges: Gauge[] = [];
  const done = new Set<string>();
  for (const d of devices) {
    const g = groupOf(d);
    const members = g ? groups.get(g)! : [d];
    if (members.length < 2) {
      gauges.push({ key: d.key, title: d.name, lead: d, members });
      continue;
    }
    if (done.has(g!)) continue;
    done.add(g!);
    const sorted = [...members].sort((a, b) => PART_TYPES[a.type!].rank - PART_TYPES[b.type!].rank);
    // The lowest part, whichever it is: a flat case matters as much as a flat bud, and the parts say which.
    const lead = sorted.reduce((low, m) => (m.level < low.level ? m : low));
    gauges.push({
      key: `group:${g}`,
      title: sharedName(sorted.map((m) => m.name)) || lead.name,
      lead,
      parts: sorted.map((m) => `${PART_TYPES[m.type!].label} ${m.level}%`).join(" · "),
      members: sorted,
    });
  }
  return gauges;
}
