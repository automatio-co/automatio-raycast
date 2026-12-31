#!/bin/bash
mkdir -p out; n=0
shot(){ n=$((n+1)); screencapture -x "out/$(printf %02d $n)-$1.png"; }
sw_vers; system_profiler SPDisplaysDataType | grep -i -E 'resolution|retina|UI looks'
brew install --cask raycast > out/brew.log 2>&1; tail -3 out/brew.log
xattr -dr com.apple.quarantine /Applications/Raycast.app
clang -framework Cocoa -o /tmp/display shots/display.m && (/tmp/display > out/display.log 2>&1 &) ; sleep 6; cat out/display.log
defaults read /Applications/Raycast.app/Contents/Info.plist CFBundleShortVersionString
sed -i '' 's#https://automatio.ai";#http://127.0.0.1:8787";#' automatio/src/lib/client.ts
node shots/replay.mjs > out/replay.log 2>&1 &
( cd automatio && npm ci > ../out/npm.log 2>&1; tail -3 ../out/npm.log )
defaults write com.raycast.macos onboardingSkipped -bool true
defaults write com.raycast.macos onboardingCompleted -bool true
defaults write com.raycast.macos raycastShouldFollowSystemAppearance -bool false
open /Applications/Raycast.app; sleep 15; shot started; pgrep -lf Raycast | head
( cd automatio && npx ray develop > ../out/dev.log 2>&1 ) &
sleep 25; shot develop; cat out/dev.log | tail -20
open "raycast://extensions/automatio/automatio/search-web?arguments=%7B%22query%22%3A%22heat%20pumps%20in%20cold%20climates%20efficiency%22%7D"; sleep 6; shot deeplink
ui(){ osascript -e 'tell application "System Events" to tell process "Raycast" to get {role, name, description, position, size} of (every UI element of every window)' 2>&1 | head -c 1500; echo; }
ui
# the hotkey opens the root search
osascript -e 'tell application "System Events" to key code 49 using option down'; sleep 3; shot hotkey; ui
osascript -e 'tell application "System Events" to keystroke "search web"'; sleep 3; shot typed
osascript -e 'tell application "System Events" to key code 36'; sleep 4; shot entered
cat out/dev.log | tail -20; cat out/replay.log
