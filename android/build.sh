#!/bin/bash
# MaçPanel Android uygulamasını derler ve imzalar.
# Gerekenler (Ubuntu): apt install aapt apksigner zipalign dalvik-exchange openjdk-21-jdk-headless
# Kullanım: ANDROID_JAR=<android çatısı jar> KEY=<imza.jks> KEY_PASS=<parola> ./build.sh <çıktı.apk>
set -e
cd "$(dirname "$0")"
OUT="$(realpath -m "${1:-macpanel.apk}")"; B="${BUILD:-$(mktemp -d)}"; rm -rf "$B"; mkdir -p "$B/gen" "$B/classes" "$B/assets/site"
for f in index.html bg.html saha.html css js fonts img; do cp -r "../$f" "$B/assets/site/"; done
rm -f "$B"/assets/site/img/apk-qr.svg "$B"/assets/site/img/icon-*.png
aapt package -f -m -J "$B/gen" -M AndroidManifest.xml -S res -I "$ANDROID_JAR"
javac -nowarn -Xlint:-options --release 8 -encoding UTF-8 -cp "$ANDROID_JAR" -d "$B/classes" $(find src "$B/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output="$B/classes.dex" "$B/classes"
aapt package -f -M AndroidManifest.xml -S res -A "$B/assets" -I "$ANDROID_JAR" -F "$B/raw.apk"
(cd "$B" && aapt add raw.apk classes.dex >/dev/null)
zipalign -f -p 4 "$B/raw.apk" "$B/aligned.apk"
apksigner sign --ks "$KEY" --ks-pass env:KEY_PASS --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --out "$OUT" "$B/aligned.apk"
rm -f "$OUT.idsig"; ls -l "$OUT"
