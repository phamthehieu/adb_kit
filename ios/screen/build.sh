#!/bin/sh
# Builds resources/mac/ios-screen for both kinds of Mac (needs Xcode's command line tools).
set -e
cd "$(dirname "$0")"
out=../../resources/mac
tmp=$(mktemp -d)
for a in arm64 x86_64; do swiftc -O -target $a-apple-macos13.0 main.swift -o "$tmp/$a"; done
mkdir -p "$out"
lipo -create "$tmp/arm64" "$tmp/x86_64" -output "$out/ios-screen"
strip -x "$out/ios-screen"
codesign --force --sign - "$out/ios-screen"
rm -r "$tmp"
