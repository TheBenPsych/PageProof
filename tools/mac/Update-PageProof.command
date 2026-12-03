#!/bin/bash
# ---------------------------------------------------------------------------------------
#  Update PageProof (Mac). Double-click this file to install or update PageProof.
#  It downloads PageProof.zip from the PageProof downloads page on GitHub and puts it into
#  Documents/PageProof/Install (your own Documents folder, whoever is signed in to this Mac).
#  Your saved work is not in Install, so it is not touched. Then press Reload on
#  PageProof's card in chrome://extensions or edge://extensions.
#  It only uses tools that come with every Mac (curl, unzip, rsync), and nothing else.
#  It never changes anything outside Documents/PageProof/Install.
# ---------------------------------------------------------------------------------------
set -u

# The public downloads page holds only the newest PageProof.zip (the code itself is private).
# Two addresses for the same file, in case one of them hiccups.
URLS=("https://github.com/happyfuntimeapps/downloads/raw/main/PageProof.zip"
      "https://raw.githubusercontent.com/happyfuntimeapps/downloads/main/PageProof.zip")
INSTALL="$HOME/Documents/PageProof/Install"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/PageProof-update.XXXXXX")"

green() { printf '\033[32m%s\033[0m\n' "$1"; }
red()   { printf '\033[31m%s\033[0m\n' "$1"; }

# The "name" and "version" lines of a manifest.json (no extra tools needed to read it).
field() { [ -f "$1/manifest.json" ] && sed -n "s/^  \"$2\": *\"\\([^\"]*\\)\".*/\\1/p" "$1/manifest.json" | head -1; }

finish() {
  rm -rf "$TMP"
  echo
  echo "  You can close this window now."
  echo
}
trap finish EXIT

stop() {
  echo
  red "  Update stopped: $1"
  echo "  Your PageProof was not changed. You can still update by hand from:"
  echo "  https://github.com/happyfuntimeapps/downloads"
  exit 1
}

echo
printf '\033[36m  PageProof update\033[0m\n'
echo "  ----------------"

OLD_NAME="$(field "$INSTALL" name)"
OLD_VER="$(field "$INSTALL" version)"
if [ -n "$OLD_NAME" ] && [ "$OLD_NAME" != "PageProof" ]; then
  stop "$INSTALL holds something that is not PageProof, so nothing was changed."
fi
if [ -z "$OLD_NAME" ] && [ -d "$INSTALL" ] && [ -n "$(ls -A "$INSTALL" 2>/dev/null | grep -v '^\.DS_Store$')" ]; then
  stop "$INSTALL has files in it but no PageProof, so nothing was changed. Empty it or check the folder."
fi
echo "  Now installed:  ${OLD_VER:-nothing yet}"

echo "  Downloading the newest version..."
GOT=""
WHY=""
for URL in "${URLS[@]}"; do
  # Each address is tried 3 times, because GitHub sometimes hiccups for a moment.
  for TRY in 1 2 3; do
    rm -rf "$TMP/new" "$TMP/PageProof.zip"
    if WHY="$(curl -fsSL --retry 2 -o "$TMP/PageProof.zip" "$URL" 2>&1)" && unzip -q "$TMP/PageProof.zip" -d "$TMP/new" 2>/dev/null; then
      GOT=1; break
    fi
    [ -z "$WHY" ] && WHY="the file could not be unzipped"
    [ "$TRY" -lt 3 ] && sleep $((3 * TRY))
  done
  [ -n "$GOT" ] && break
  printf '\033[33m  That address did not answer (%s), trying the other one...\033[0m\n' "$WHY"
done
[ -n "$GOT" ] || stop "The download did not work ($WHY). Check the internet connection and try again."

NEW_NAME="$(field "$TMP/new" name)"
NEW_VER="$(field "$TMP/new" version)"
[ "$NEW_NAME" = "PageProof" ] || stop "The download does not look like PageProof, so nothing was changed."
echo "  Newest version: $NEW_VER"

if [ -n "$OLD_VER" ] && [ "$OLD_VER" = "$NEW_VER" ]; then
  echo
  green "  You already have the newest version. Nothing to do."
  exit 0
fi

mkdir -p "$INSTALL" || stop "Could not make the folder $INSTALL."
# Make Install an exact copy of the new version (old program files that are gone are removed).
if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete --exclude '.DS_Store' "$TMP/new/" "$INSTALL/" || stop "Copying into $INSTALL failed. Is the folder open in another program?"
else
  # No rsync (very unusual on a Mac): empty Install (it only ever holds PageProof, checked above),
  # then copy the new version in.
  find "$INSTALL" -mindepth 1 -delete && cp -R "$TMP/new/." "$INSTALL/" || stop "Copying into $INSTALL failed. Is the folder open in another program?"
fi

echo
green "  Done: PageProof $NEW_VER is in $INSTALL"
echo
if [ -n "$OLD_VER" ]; then
  echo "  Last step: in Chrome or Edge, open the extensions page (chrome://extensions or"
  echo "  edge://extensions) and press the round arrow (Reload) on PageProof's card."
else
  echo "  First time only: in Chrome or Edge, open chrome://extensions (or edge://extensions),"
  echo "  turn on Developer mode, click Load unpacked and choose this folder:"
  echo "  $INSTALL"
  echo "  (Tip: in that window press Shift+Command+G and paste ~/Documents/PageProof/Install)"
  echo "  After that, updating is just: double-click this file, then press Reload."
fi
exit 0
