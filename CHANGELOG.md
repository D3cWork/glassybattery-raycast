# GlassyBattery Changelog

## [Install GlassyBattery] - {PR_MERGE_DATE}

- Without GlassyBattery, Device Batteries installs it: the whole app, or command line only (the app in the background, no Dock or menu bar icon, plus `glassybattery` in `/usr/local/bin`). Downloads are checked against GitHub's checksum and the app's signature.
- Device Batteries can add the `glassybattery` terminal command to an existing install.

## [Device Batteries Widget] - {PR_MERGE_DATE}

- A root-search widget with every device's battery, the lowest first: a compact list by default (a line each, up to three columns), or tiles, rings or dials.
- A set of AirPods is one entry, at its lowest part's level, with each part's level beside it.

## [Initial Version] - {PR_MERGE_DATE}

- Device Batteries: search every device's battery, filter to low or charging, copy levels, open GlassyBattery's panel.
- Battery in Menu Bar: the lowest battery, or a chosen device, with every device in its menu.
