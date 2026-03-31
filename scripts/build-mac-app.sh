#!/bin/bash
# Build ClearMark macOS .app bundle
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
APP_NAME="ClearMark"
APP_DIR="$PROJECT_DIR/dist/${APP_NAME}.app"
CONTENTS_DIR="$APP_DIR/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"
SERVER_DIR="$RESOURCES_DIR/server"

echo "=== Building ClearMark macOS App ==="

# Step 1: Build Next.js
echo "[1/6] Building Next.js..."
cd "$PROJECT_DIR"
npm run build

# Step 2: Create .app directory structure
echo "[2/6] Creating .app bundle..."
rm -rf "$APP_DIR"
mkdir -p "$MACOS_DIR" "$RESOURCES_DIR" "$SERVER_DIR"

# Step 3: Copy standalone server
echo "[3/6] Copying standalone server..."
cp -R "$PROJECT_DIR/.next/standalone/." "$SERVER_DIR/"
# Copy static assets (required for standalone)
mkdir -p "$SERVER_DIR/.next/static"
cp -R "$PROJECT_DIR/.next/static/." "$SERVER_DIR/.next/static/"
# Copy public folder
if [ -d "$PROJECT_DIR/public" ]; then
  cp -R "$PROJECT_DIR/public" "$SERVER_DIR/public"
fi
# Only copy .env.example (never copy .env.local with real keys)
if [ -f "$PROJECT_DIR/.env.example" ]; then
  cp "$PROJECT_DIR/.env.example" "$SERVER_DIR/"
fi

# Step 4: Copy icon
echo "[4/6] Setting up resources..."
if [ -f "$SCRIPT_DIR/ClearMark.icns" ]; then
  cp "$SCRIPT_DIR/ClearMark.icns" "$RESOURCES_DIR/AppIcon.icns"
fi

# Step 5: Create Info.plist
echo "[5/6] Creating Info.plist..."
cat > "$CONTENTS_DIR/Info.plist" << 'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleName</key>
    <string>ClearMark</string>
    <key>CFBundleDisplayName</key>
    <string>ClearMark</string>
    <key>CFBundleIdentifier</key>
    <string>com.clearmark.app</string>
    <key>CFBundleVersion</key>
    <string>1.0.0</string>
    <key>CFBundleShortVersionString</key>
    <string>1.0.0</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleSignature</key>
    <string>????</string>
    <key>CFBundleExecutable</key>
    <string>ClearMark</string>
    <key>CFBundleIconFile</key>
    <string>AppIcon</string>
    <key>LSMinimumSystemVersion</key>
    <string>12.0</string>
    <key>NSHighResolutionCapable</key>
    <true/>
    <key>LSUIElement</key>
    <false/>
    <key>NSSupportsAutomaticTermination</key>
    <false/>
    <key>NSSupportsSuddenTermination</key>
    <false/>
</dict>
</plist>
PLIST

# Step 6: Compile native Swift launcher
echo "[6/6] Compiling native launcher..."
swiftc \
  -O \
  -o "$MACOS_DIR/ClearMark" \
  -target arm64-apple-macosx12.0 \
  -framework Cocoa \
  -framework WebKit \
  "$SCRIPT_DIR/ClearMarkApp.swift"

echo ""
echo "=== ClearMark.app built successfully ==="
echo "Location: $APP_DIR"
echo ""
echo "To install, run:"
echo "  cp -R \"$APP_DIR\" ~/Desktop/"
echo ""
