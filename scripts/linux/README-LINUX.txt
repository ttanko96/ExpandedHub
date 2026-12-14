ExpandedHub for Linux (x86_64)
==============================

Install:
  1. Unzip this file (keep the folder together).
  2. Open a terminal in the unzipped folder and run:   ./install.sh
     (if it says "Permission denied":                bash install.sh)
  3. Start ExpandedHub from the applications menu.

It installs for your user only, into ~/.local/share/ExpandedHub. It asks once
for sudo to set up the browser sandbox (chrome-sandbox); say no and the hub
starts with --no-sandbox instead.

Try it without installing:   ./app/expandedhub --no-sandbox

Remove:   ./install.sh --uninstall
  Use the 1.3.1 or newer uninstall script to keep the Data folder.
  New installs use ~/.local/share/ExpandedHub/Data by default.
  Existing projects stay in their original locations.

On Linux the hub installs each project's Linux version. Projects made for
Windows only show "Not available for Linux". Python, FFmpeg and the tools
Tekken 3 Expanded is built with (cmake, ninja, a C compiler, pkg-config and
development files) come from your distribution's package manager: the install
dialog lists what is missing.

Updates: this zip does not update itself. When the hub shows an update, it
opens the release page: download the new zip and run ./install.sh again.
