# GlassyBattery for Raycast

The battery of your Mac and every device near it — iPhone, iPad, Apple Watch, AirPods, Magic Keyboard / Mouse / Trackpad, third-party Bluetooth devices, and anything apps add through BatteryBridge — in Raycast, from [GlassyBattery](https://github.com/D3cWork/GlassyBattery)'s command line tool.

## Commands

### Device Batteries
Search every device GlassyBattery has found: its level, whether it's charging, on power, paused or on battery, and when it was last read. Filter to low or charging devices from the search bar.

| Action | Shortcut |
|---|---|
| Copy Battery Level | ↵ |
| Copy All Battery Levels | ⌘ ⇧ C |
| Refresh | ⌘ R |
| Show GlassyBattery Panel | ⌘ O |

### Battery in Menu Bar
Keeps the lowest battery of any device running on battery in the menu bar, red once it's low — or one device you name in the command's preferences. Its menu lists every device, the low ones first. Run the command once to turn it on; it refreshes every minute.

### Device Batteries widget
A card in Raycast's root search with every device's battery, the lowest first. By default it's a compact list — a line per device and up to three columns, so even a narrow card shows several: the device's icon tinted by its level, its name without the owner's ("iPhone", not "Xiding's iPhone"), and its level at the end, red when low, orange under half, green above or on power, with a bolt while charging. A set of AirPods is one line, at its lowest part's level, with each part beside it: "L 16% · R 80% · Case 75%". Readings over half an hour old go grey, with their age. Click a device for the Device Batteries list. The card re-reads every minute while it's shown and every five minutes in the background.

Add it from Raycast's **Manage Widgets** (Raycast 2.16 or later). Its settings pick the style (compact list, tiles, rings or dials), the order (lowest first, or GlassyBattery's own) and whether to leave out owners' names.

## Requirements
The extension reads the batteries [GlassyBattery](https://github.com/D3cWork/GlassyBattery) finds. If it isn't installed, **Device Batteries** offers to install it — or click the widget, or *Install GlassyBattery…* in the menu bar command:

- **Install GlassyBattery** — the whole app, in your menu bar, with its own panel, widgets and alerts.
- **Install Command Line Only** — the same app, running in the background with no Dock or menu bar icon, plus the `glassybattery` command in `/usr/local/bin` for your terminal (macOS asks for an administrator's password; skip it and the extension still works). The command can't stand alone: it reports what the running app finds. To see the app's settings, open GlassyBattery from Applications again.

Either way the extension downloads the latest release from GitHub, checks it against the checksum GitHub published, checks the app inside is GlassyBattery and its signature holds, and copies it to `/Applications` (or `~/Applications` without an administrator account). GlassyBattery's builds are ad-hoc signed, not notarized, so the install clears the download quarantine, as its release notes ask. You can also [download it yourself](https://github.com/D3cWork/GlassyBattery/releases/latest).

The extension runs `/usr/local/bin/glassybattery` when it's there, or the copy inside `GlassyBattery.app`; running it starts GlassyBattery if it isn't running. Device Batteries can add the terminal command later too: *Add Glassybattery Command to Terminal*. GlassyBattery 1.17 and later tell the extension each device's kind, for the right icon and "charging" vs. "on power"; earlier versions work, with icons guessed from names.

## Preferences

| Preference | |
|---|---|
| Command Line Tool | A path to `glassybattery`, if it's somewhere else. |
| Nearcast | Also list the devices other Macs share through GlassyBattery's Nearcast. |
| Low Battery | The level a device counts as low below: 10, 20, 30 or 40%. |
| Device *(menu bar)* | The device to show instead of the lowest. |
| Title *(menu bar)* | Show the device's name beside its level. |
| Order *(widget)* | Lowest battery first, or GlassyBattery's order. |
| Style *(widget)* | Compact list, tiles, rings or dials. |
| Names *(widget)* | Leave out the owner's name. |

## Development

```sh
npm install
npm run dev     # loads the extension into Raycast and rebuilds on change
npm run lint
npm run build
```

## License
MIT. GlassyBattery itself is AGPL-3.0; this extension only runs its command.
