#!/usr/bin/env bash
# Sur un téléphone simulé : installe l'app, l'ouvre, vérifie qu'elle tient et que la page s'affiche. Une capture pour regarder.
set -euo pipefail
mkdir -p captures
adb install -r "$1"
adb logcat -c
adb shell am start -W -n com.thelfmethod.coaching/.MainActivity
sleep 40
adb exec-out screencap -p > captures/ouverture.png
adb logcat -d > captures/journal.txt
if ! adb shell pidof com.thelfmethod.coaching >/dev/null; then echo "L'app s'est fermée"; grep -A30 "FATAL EXCEPTION" captures/journal.txt || tail -60 captures/journal.txt; exit 1; fi
if grep -q "FATAL EXCEPTION" captures/journal.txt; then grep -A30 "FATAL EXCEPTION" captures/journal.txt; exit 1; fi
if grep -E "Capacitor/Console.*(Uncaught|ReferenceError|TypeError)" captures/journal.txt; then echo "Erreur dans la page"; exit 1; fi
# le bouton retour à l'accueil met l'app à l'arrière-plan sans la fermer
adb shell input keyevent KEYCODE_BACK
sleep 3
adb shell pidof com.thelfmethod.coaching >/dev/null
echo "Tout est bon"
