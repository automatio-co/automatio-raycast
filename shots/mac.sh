#!/bin/bash
# Installs Raycast on a throwaway Mac, opens the four commands and saves pictures of 2000 x 1250 pixels.
mkdir -p out/all; n=0
all(){ n=$((n+1)); screencapture -x "out/all/$(printf %02d $n)-$1.png"; }
key(){ osascript -e "tell application \"System Events\" to key code $1 ${2:-}"; }
words(){ osascript -e "tell application \"System Events\" to keystroke \"$1\""; }
brew install --cask raycast > out/brew.log 2>&1; tail -1 out/brew.log
xattr -dr com.apple.quarantine /Applications/Raycast.app
clang -framework Cocoa -o /tmp/display shots/display.m && (/tmp/display > out/display.log 2>&1 &); sleep 6; cat out/display.log
osascript -e 'tell application "System Events" to tell appearance preferences to set dark mode to true'
defaults write com.apple.dock autohide -bool true; killall Dock
osascript -e "tell application \"System Events\" to tell every desktop to set picture to \"$PWD/shots/background.png\""
sed -i '' 's#https://automatio.ai";#http://127.0.0.1:8787";#' automatio/src/lib/client.ts
node shots/replay.mjs > out/replay.log 2>&1 &
( cd automatio && npm ci > ../out/npm.log 2>&1 )
defaults write com.raycast.macos onboardingSkipped -bool true
defaults write com.raycast.macos onboardingCompleted -bool true
open /Applications/Raycast.app; sleep 12
( cd automatio && npx ray develop > ../out/dev.log 2>&1 ) & sleep 25
# The window is centred: take 1000 x 625 points around it.
picture(){
  b=$(osascript -e 'tell application "System Events" to tell process "Raycast" to get {position, size} of window 1' | tr -d ' '); IFS=, read -r x y w h <<< "$b"; echo "$1 window $b"
  screencapture -x -R "$((x+w/2-500)),$((y+h/2-312)),1000,625" "out/$1.png"; sips -g pixelWidth -g pixelHeight "out/$1.png" | tail -2
}
go(){ open "raycast://extensions/automatio/automatio/$1"; sleep 4; key 36; sleep "${2:-6}"; }
Q='%7B%22query%22%3A%22heat%20pumps%20in%20cold%20climates%20efficiency%22%7D'
go "search-web?arguments=$Q"; all first
words "aut_FAKE"; sleep 1; all key; key 36 "using command down"; sleep 9; all search; picture search
go my-tasks; all tasks; picture tasks
key 36; sleep 5; all result; picture result
go "read-web-page?arguments=%7B%22url%22%3A%22https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FHeat_pump%22%7D" 7; all page; picture page
go run-task; words "Which Python versions still get security fixes today, and until when?"; sleep 2; all run; picture run
cat out/replay.log; tail -5 out/dev.log
