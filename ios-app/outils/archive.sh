#!/bin/bash
# Archive de l'app, signée « ad hoc » : elle porte les droits Apple Santé sans demander de compte. La vraie signature se fait à l'export.
# Usage : outils/archive.sh <chemin.xcarchive> <numéro de build>
set -euo pipefail
xcodebuild -quiet -project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath "$1" \
  CURRENT_PROJECT_VERSION="$2" CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- AD_HOC_CODE_SIGNING_ALLOWED=YES CODE_SIGNING_REQUIRED=NO archive
APP="$1/Products/Applications/App.app"
codesign -d --entitlements - --xml "$APP" | grep -q com.apple.developer.healthkit.background-delivery || { echo "Droits Apple Santé absents de l'archive"; exit 1; }
[ "$(/usr/libexec/PlistBuddy -c 'Print CFBundleVersion' "$APP/Info.plist")" = "$2" ]
echo "Archive prête, build $2"
