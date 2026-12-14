#!/bin/bash
# ExpandedHub for Linux: installs the hub for this user into
# ~/.local/share/ExpandedHub and adds it to the applications menu.
# Run it from a terminal in this folder:  ./install.sh   (or  bash install.sh)
# To remove it again:  ./install.sh --uninstall
set -e
here="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
data="${XDG_DATA_HOME:-$HOME/.local/share}"
dest="$data/ExpandedHub"
entry="$data/applications/expandedhub.desktop"
icon="$data/icons/hicolor/512x512/apps/expandedhub.png"

# Keep Data and any user-created folders across upgrades and uninstall.
remove_runtime() {
    [ ! -L "$dest" ] || { echo "Refusing to modify a linked installation directory."; exit 1; }
    rm -rf -- "$dest"/{locales,resources}
    rm -f -- "$dest"/{expandedhub,chrome-sandbox,chrome_crashpad_handler,chrome_100_percent.pak,chrome_200_percent.pak,icudtl.dat,libEGL.so,libGLESv2.so,libffmpeg.so,libvk_swiftshader.so,libvulkan.so.1,LICENSE.electron.txt,LICENSES.chromium.html,resources.pak,snapshot_blob.bin,v8_context_snapshot.bin,vk_swiftshader_icd.json}
}

if [ "$1" = "--uninstall" ]; then
    remove_runtime
    rmdir "$dest" 2>/dev/null || true
    rm -f -- "$entry" "$icon" "${XDG_CONFIG_HOME:-$HOME/.config}/autostart/expandedhub.desktop"
    echo "ExpandedHub removed. Your settings and installed projects are kept."
    exit 0
fi

if [ "$(uname -m)" != "x86_64" ]; then
    echo "This ExpandedHub is for 64-bit x86 PCs (x86_64); this machine is $(uname -m)."
    exit 1
fi

echo "Installing ExpandedHub into $dest ..."
remove_runtime
mkdir -p "$dest" "$(dirname "$entry")" "$(dirname "$icon")"
for item in "$here/app/"*; do
    if [ "${item##*/}" != Data ]; then cp -a "$item" "$dest/"; fi
done
cp "$here/icon.png" "$icon"
chmod 755 "$dest/expandedhub" "$dest/chrome_crashpad_handler" 2>/dev/null || true

# Chromium's sandbox helper must belong to root with the setuid bit; without it
# (and on systems that block user namespaces, like Ubuntu 24.04) the hub starts
# only with --no-sandbox.
flags=""
echo
echo "ExpandedHub's browser sandbox needs one file owned by root (chrome-sandbox)."
read -r -p "Set it up now with sudo? [Y/n] " answer
if [[ ! "$answer" =~ ^[Nn] ]] && sudo chown root:root "$dest/chrome-sandbox" && sudo chmod 4755 "$dest/chrome-sandbox"; then
    echo "Sandbox set up."
else
    flags=" --no-sandbox"
    echo "Skipped: ExpandedHub will start with --no-sandbox."
fi

quoted="\"$(printf '%s' "$dest/expandedhub" | sed 's/["`$\\]/\\&/g')\""
cat > "$entry" <<EOF
[Desktop Entry]
Type=Application
Name=ExpandedHub
Comment=Mod manager and updater for Tekken 3 community projects
Exec=$quoted$flags %U
Icon=expandedhub
Terminal=false
Categories=Game;
StartupWMClass=ExpandedHub
EOF
chmod 644 "$entry"
command -v update-desktop-database >/dev/null && update-desktop-database "$(dirname "$entry")" >/dev/null 2>&1 || true

echo
echo "Done. Start ExpandedHub from the applications menu, or run:"
echo "    \"$dest/expandedhub\"$flags"
