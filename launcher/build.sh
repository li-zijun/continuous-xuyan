#!/bin/bash
# Build the macOS launcher. Supports default (local clone), --test, and --portable (self-contained DMG).
set -euo pipefail
cd "$(dirname "$0")"
root="$(cd .. && pwd -P)"
out="${OUT_DIR:-$root/dist-release}"
tmp="${BUILD_DIR:-${TMPDIR:-/tmp}/yanxu-build-cache}"
mkdir -p "$tmp" "$out"
flags=(-swift-version 5 -target "$(uname -m)-apple-macos13.0" -module-cache-path "$tmp/icon-cache")
maps="$(xcode-select -p)/usr/include/swift"
if [[ -f "$maps/module.modulemap" && -f "$maps/bridging.modulemap" ]] && grep -q SwiftBridging "$maps/module.modulemap" && grep -q SwiftBridging "$maps/bridging.modulemap"; then
    : > "$tmp/icon-empty.modulemap"
    python3 - "$maps" "$tmp" <<'PY'
import sys,json,pathlib
maps,tmp=map(pathlib.Path,sys.argv[1:])
(tmp/"icon-map.json").write_text(json.dumps({"version":0,"roots":[{"type":"file","name":str(maps/"module.modulemap"),"external-contents":str(tmp/"icon-empty.modulemap")}]}))
PY
    flags+=(-vfsoverlay "$tmp/icon-map.json" -Xcc -ivfsoverlay -Xcc "$tmp/icon-map.json")
fi
mode="${1:-local}"
research_dir="$root"
if [[ "$mode" == '--test' ]]; then
    app="$tmp/ResearchCheck.app"
    flags+=(-D LAUNCHER_TEST)
    bundle="local.yanxu.ResearchLauncher.Check"
elif [[ "$mode" == '--portable' ]]; then
    app="$out/Continuous 研序.app"
    flags+=(-O)
    bundle="local.yanxu.ResearchLauncher"
    research_dir=""
else
    app="$out/研序.app"
    flags+=(-O)
    bundle="local.yanxu.ResearchLauncher"
fi
if [[ ! -e "$tmp/Yanxu.icns" || MakeIcon.swift -nt "$tmp/Yanxu.icns" ]]; then
    xcrun swiftc "${flags[@]}" MakeIcon.swift -o "$tmp/icon-generator"
    "$tmp/icon-generator" "$tmp/Yanxu.iconset"
    iconutil -c icns "$tmp/Yanxu.iconset" -o "$tmp/Yanxu.icns"
fi
xcrun swiftc "${flags[@]}" -parse-as-library Service.swift main.swift -o "$tmp/Yanxu-${bundle}"
dest="$app"
stage="$(mktemp -d "${TMPDIR:-/tmp}/yanxu-build.XXXXXXXX")"
trap 'rm -rf -- "$stage"' EXIT
app="$stage/$(basename "$dest")"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$tmp/Yanxu-${bundle}" "$app/Contents/MacOS/Yanxu"
cp "$tmp/Yanxu.icns" "$app/Contents/Resources/Yanxu.icns"

if [[ "$mode" == '--portable' ]]; then
    wb="$app/Contents/Resources/workbench"
    mkdir -p "$wb/web"
    cp "$root/requirements.txt" "$root/start.py" "$root/start.sh" "$wb/"
    chmod +x "$wb/start.sh"
    rsync -a --exclude '__pycache__' --exclude '*.pyc' --exclude '.DS_Store' "$root/backend" "$wb/"
    rsync -a --exclude '.DS_Store' "$root/web/dist" "$wb/web/"
    rsync -a --exclude '.DS_Store' "$root/pipelines" "$wb/"
    rsync -a --exclude '.DS_Store' "$root/skills_pack" "$wb/"
fi

python3 - "$app" "$research_dir" "$bundle" <<'PY'
import sys,plistlib,pathlib
app,root,bundle=sys.argv[1:]
settings=dict(
    CFBundleName="Continuous 研序",CFBundleDisplayName="Continuous 研序",CFBundleExecutable="Yanxu",
    CFBundleIdentifier=bundle,CFBundlePackageType="APPL",CFBundleInfoDictionaryVersion="6.0",
    CFBundleShortVersionString="1.0.0",CFBundleVersion="1",CFBundleDevelopmentRegion="zh_CN",
    CFBundleIconFile="Yanxu.icns",LSMinimumSystemVersion="13.0",
    NSHighResolutionCapable=True,NSPrincipalClass="NSApplication",
    NSHumanReadableCopyright="Continuous 研序 · 研思有径，序以成章 · Continuous is created by Continuous",
    ResearchDirectory=root,
    NSDocumentsFolderUsageDescription="读取本机的研序服务、任务材料和项目记录，并将新结果保存到项目目录。",
    NSAppTransportSecurity=dict(NSAllowsLocalNetworking=True),
    LSApplicationCategoryType="public.app-category.productivity"
)
(pathlib.Path(app)/"Contents/Info.plist").write_bytes(plistlib.dumps(settings))
PY
plutil -lint "$app/Contents/Info.plist"
codesign --force --deep --sign - --timestamp=none "$app"
codesign --verify --strict --deep --verbose=1 "$app"
rm -rf "$dest"
ditto --norsrc --noextattr "$app" "$dest"
codesign --verify --strict --deep "$dest"
printf '%s\n' "$dest"
