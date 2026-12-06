#!/bin/sh
# Phase 398: an Xcode build phase. Copies what ios/scripts/stage.js staged into
# the product being built, keeping its folders: the extension's files into the
# Safari extension, the calculator into the app's Calculator/ folder. Stops the
# build when nothing is staged, so a build can never ship without them.
#
# Phase 400: the calculator's phase also copies the Shop tab's files, so the
# Xcode project needs no new build phase: shop/app/ (the bridge and the list
# of stores that work best in Safari) into the app's Shop/ folder in every
# build, and shop/test/ (the benchmark's card reader and the saved store pages
# the UI tests load) into ShopTest/ in Debug builds only, never in Release.
#
#   copy-staged.sh extension|calculator
#
# Phase 406: and the setup guide's pictures, guide/ into the app's Guide/
# folder, in every build.
#
# Phase 410: and the My sizes tab's script, mysizes/ into the app's MySizes/
# folder, in every build (it runs after Calculator/'s two built files).
#
# MEASURED_STAGED (an environment variable or build setting) names the staged
# folder; by default ios/build/staged.
set -eu
what="$1"
staged="${MEASURED_STAGED:-$PROJECT_DIR/build/staged}"
resources="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH"
dest="$resources"
case "$what" in
  extension) from="$staged/extension"; check="manifest.json" ;;
  calculator) from="$staged/calculator"; check="bra-size-calculator.js"; dest="$dest/Calculator" ;;
  *) echo "error: copy-staged.sh: unknown part '$what'" >&2; exit 1 ;;
esac
if [ ! -f "$from/$check" ]; then
  echo "error: nothing staged in $from. Run: node ios/scripts/stage.js (from measured-extension/)" >&2
  exit 1
fi
mkdir -p "$dest"
# Each file is copied as staged (no stripping, no conversion).
/usr/bin/rsync -a --exclude '.DS_Store' "$from/" "$dest/"
echo "copy-staged.sh: $what from $from to $dest"

if [ "$what" = "calculator" ]; then
  if [ ! -f "$staged/shop/app/shop-bridge.js" ]; then
    echo "error: the Shop tab's files are not staged in $staged/shop. Run: node ios/scripts/stage.js (from measured-extension/)" >&2
    exit 1
  fi
  mkdir -p "$resources/Shop"
  /usr/bin/rsync -a --exclude '.DS_Store' "$staged/shop/app/" "$resources/Shop/"
  echo "copy-staged.sh: the Shop tab's files to $resources/Shop"
  if [ -z "$(ls "$staged/guide/" 2>/dev/null)" ]; then
    echo "error: the setup guide's pictures are not staged in $staged/guide. Run: node ios/scripts/stage.js (from measured-extension/)" >&2
    exit 1
  fi
  mkdir -p "$resources/Guide"
  /usr/bin/rsync -a --exclude '.DS_Store' "$staged/guide/" "$resources/Guide/"
  echo "copy-staged.sh: the setup guide's pictures to $resources/Guide"
  if [ ! -f "$staged/mysizes/my-sizes.js" ]; then
    echo "error: the My sizes tab's script is not staged in $staged/mysizes. Run: node ios/scripts/stage.js (from measured-extension/)" >&2
    exit 1
  fi
  mkdir -p "$resources/MySizes"
  /usr/bin/rsync -a --exclude '.DS_Store' "$staged/mysizes/" "$resources/MySizes/"
  echo "copy-staged.sh: the My sizes tab's script to $resources/MySizes"
  if [ "${CONFIGURATION:-}" = "Debug" ]; then
    mkdir -p "$resources/ShopTest"
    /usr/bin/rsync -a --exclude '.DS_Store' "$staged/shop/test/" "$resources/ShopTest/"
    echo "copy-staged.sh: the Shop tab's test files to $resources/ShopTest (Debug only)"
  fi
fi
