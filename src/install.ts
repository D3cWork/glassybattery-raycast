import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export const RELEASES_URL = "https://github.com/D3cWork/GlassyBattery/releases/latest";
const LATEST_API = "https://api.github.com/repos/D3cWork/GlassyBattery/releases/latest";
const BUNDLE_ID = "com.deckirin.GlassyBattery";
export const CLI_LINK = "/usr/local/bin/glassybattery";

/**
 * `app`: GlassyBattery as it comes, in the menu bar.
 * `cli`: the same app with no Dock or menu bar icon (its "Show GlassyBattery: None" setting), plus the
 * `glassybattery` command in /usr/local/bin. The command only reads what the running app finds, so
 * "command line only" still needs the app; it just never shows itself.
 */
export type InstallMode = "app" | "cli";

export interface Release {
  version: string;
  url: string;
  /** "sha256:…" as GitHub computed it on upload. */
  digest?: string;
  size: number;
}

export async function latestRelease(): Promise<Release> {
  const response = await fetch(LATEST_API, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "glassybattery-raycast" },
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for the latest release`);
  const release = (await response.json()) as {
    tag_name: string;
    assets: { name: string; browser_download_url: string; digest?: string | null; size: number }[];
  };
  const dmg = release.assets.find((a) => /^GlassyBattery-.*\.dmg$/.test(a.name));
  if (!dmg) throw new Error(`Release ${release.tag_name} has no disk image`);
  return {
    version: release.tag_name.replace(/^v/, ""),
    url: dmg.browser_download_url,
    digest: dmg.digest ?? undefined,
    size: dmg.size,
  };
}

async function writable(dir: string) {
  try {
    await access(dir, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** /Applications for an admin account, else ~/Applications, which needs no password. */
export async function defaultDestination(): Promise<string> {
  if (await writable("/Applications")) return "/Applications";
  const mine = join(homedir(), "Applications");
  await mkdir(mine, { recursive: true });
  return mine;
}

async function download(release: Release, file: string, progress: (text: string) => void) {
  const response = await fetch(release.url, { headers: { "User-Agent": "glassybattery-raycast" } });
  if (!response.ok || !response.body) throw new Error(`Download failed: ${response.status}`);
  const total = Number(response.headers.get("content-length")) || release.size;
  const chunks: Uint8Array[] = [];
  let received = 0;
  let shown = -1;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    const percent = total ? Math.floor((received / total) * 100) : 0;
    if (percent >= shown + 10) {
      shown = percent;
      progress(`Downloading GlassyBattery ${release.version}… ${percent}%`);
    }
  }
  const data = Buffer.concat(chunks);
  // GitHub's digest of the uploaded file: what was published is what arrived.
  if (release.digest?.startsWith("sha256:")) {
    const actual = `sha256:${createHash("sha256").update(data).digest("hex")}`;
    if (actual !== release.digest) throw new Error("The download doesn't match the published checksum");
  }
  await writeFile(file, data);
}

/** The app in the disk image is GlassyBattery and its signature holds. */
async function verifyApp(app: string) {
  const { stdout } = await run("/usr/bin/defaults", ["read", join(app, "Contents/Info"), "CFBundleIdentifier"]);
  if (stdout.trim() !== BUNDLE_ID) throw new Error(`The disk image holds ${stdout.trim()}, not GlassyBattery`);
  await run("/usr/bin/codesign", ["--verify", "--deep", "--strict", app]);
}

export interface InstallOptions {
  mode: InstallMode;
  progress: (text: string) => void;
  /** Where the app goes; `defaultDestination()` unless given. */
  destination?: string;
  /** Set the mode's preference and start the app. Off only for a dry run into a scratch folder. */
  launch?: boolean;
}

export interface InstallResult {
  app: string;
  version: string;
  /** Whether /usr/local/bin/glassybattery now points into the app; only tried for `cli`. */
  linked?: boolean;
}

export async function installGlassyBattery({
  mode,
  progress,
  destination,
  launch = true,
}: InstallOptions): Promise<InstallResult> {
  progress("Finding the latest GlassyBattery…");
  const release = await latestRelease();
  const work = await mkdtemp(join(tmpdir(), "glassybattery-"));
  const dmg = join(work, "GlassyBattery.dmg");
  const mount = join(work, "volume");
  const target = join(destination ?? (await defaultDestination()), "GlassyBattery.app");
  let mounted = false;
  try {
    await download(release, dmg, progress);

    progress("Checking GlassyBattery…");
    await mkdir(mount);
    await run("/usr/bin/hdiutil", ["attach", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", mount, dmg]);
    mounted = true;
    const source = join(mount, "GlassyBattery.app");
    await verifyApp(source);

    progress(`Copying GlassyBattery to ${target.replace(homedir(), "~").replace(/\/GlassyBattery\.app$/, "")}…`);
    await rm(target, { recursive: true, force: true });
    await run("/usr/bin/ditto", [source, target]);
  } finally {
    if (mounted) await run("/usr/bin/hdiutil", ["detach", mount, "-force"]).catch(() => undefined);
    await rm(work, { recursive: true, force: true });
  }

  // These builds are ad-hoc signed, not notarized, so a downloaded copy won't open until the download
  // quarantine is cleared — the step GlassyBattery's release notes give. The signature was checked above.
  await run("/usr/bin/xattr", ["-dr", "com.apple.quarantine", target]).catch(() => undefined);
  await verifyApp(target);

  const result: InstallResult = { app: target, version: release.version };
  if (!launch) return result;

  if (mode === "cli") {
    // Before the first launch, so it never shows a Dock or menu bar icon. Opening the app again shows
    // its settings, where this can be changed back.
    await run("/usr/bin/defaults", ["write", BUNDLE_ID, "showOn", "-string", "none"]);
  }
  progress("Starting GlassyBattery…");
  await run("/usr/bin/open", ["-g", "-a", target]);
  if (mode === "cli") result.linked = await linkCommand(target);
  return result;
}

/**
 * Puts `glassybattery` in /usr/local/bin, pointing into the app — what GlassyBattery's own
 * Preferences → General → Command Line Tool does. macOS asks for an administrator's password;
 * false when that's declined. The extension itself doesn't need the link.
 */
export async function linkCommand(app: string): Promise<boolean> {
  const cli = join(app, "Contents/Resources/abt");
  const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  const shell = `/bin/mkdir -p /usr/local/bin && /bin/ln -sf ${quote(cli)} ${CLI_LINK}`;
  const script = `do shell script ${JSON.stringify(shell)} with prompt "GlassyBattery wants to add the glassybattery command." with administrator privileges`;
  try {
    await run("/usr/bin/osascript", ["-e", script]);
    return true;
  } catch {
    return false;
  }
}
