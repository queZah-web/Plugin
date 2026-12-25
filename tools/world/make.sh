#!/usr/bin/env bash
# usage: tools/world/make.sh <bedrock-server-dir> <seed> [--probe|--repack]
# Builds the ready-made 3200 x 3200 world on a dedicated server and packs it as dist/Hollowtide-Seabed.mcworld.
# --probe stops after the landmarks; --repack puts fresh packs into the world built last time.
set -euo pipefail
S=$(realpath "$1"); SEED=$2; MODE=${3:-}; R=$(cd "$(dirname "$0")/../.." && pwd); W="$S/worlds/seabed"; PORT=${PORT:-19132}
run() { : > "$S/out.log"; (cd "$S"; { for _ in $(seq "$1"); do sleep 1; grep -q "$2" out.log && break; done; sleep 3; echo stop; sleep 6; } | LD_LIBRARY_PATH=. timeout $(($1 + 40)) ./bedrock_server > out.log 2>&1) || true; }
export HOLLOW_OUT="$S/packs_for_world"
[ "$MODE" = --repack ] || rm -rf "$W"
rm -rf "$S"/development_*_packs/Hollowtide_*; mkdir -p "$W" "$S/development_behavior_packs" "$S/development_resource_packs"
NO_DIST=1 python3 "$R/tools/build.py"
B="$S/development_behavior_packs/Hollowtide_BP"
cp -r "$HOLLOW_OUT/Hollowtide_BP" "$B"; cp -r "$HOLLOW_OUT/Hollowtide_RP" "$S/development_resource_packs/"
if [ "$MODE" != --repack ]; then
{ [ "$MODE" = --probe ] && echo 'globalThis.PROBE = true;'; cat "$R/tools/world/lay.js"; } > "$B/scripts/lay.js" || true
sed -i 's#scripts/main.js#scripts/lay.js#' "$B/manifest.json"
sed -i -E "s/^level-name=.*/level-name=seabed/; s/^level-seed=.*/level-seed=$SEED/; s/^gamemode=.*/gamemode=survival/; s/^difficulty=.*/difficulty=normal/; s/^online-mode=.*/online-mode=false/; s/^enable-lan-visibility=.*/enable-lan-visibility=false/; s/^content-log-console-output-enabled=.*/content-log-console-output-enabled=true/; s/^server-port=.*/server-port=$PORT/" "$S/server.properties"
python3 - "$W" "$HOLLOW_OUT" <<'P'
import json, sys
from pathlib import Path
w, r = Path(sys.argv[1]), Path(sys.argv[2])
for k, d in (("behavior", "BP"), ("resource", "RP")):
    m = json.loads((r / f"Hollowtide_{d}/manifest.json").read_text())["header"]
    (w / f"world_{k}_packs.json").write_text(json.dumps([{"pack_id": m["uuid"], "version": m["version"]}]))
P
run "${LIMIT:-1500}" "\[W\] DONE"
cp "$S/out.log" "$S/world.log"
grep -E "\[W\]|ERROR" "$S/world.log" | sed -E 's/^\[[^]]*\] \[Scripting\] //' | grep -v "road {" || true
[ "$MODE" = --probe ] && exit 0
fi
# the world ships with the ordinary packs, not with the builder
rm -rf "$B"; cp -r "$HOLLOW_OUT/Hollowtide_BP" "$B"
run 15 "never-matches"
grep -E "ERROR|WARN" "$S/out.log" || echo "loads clean with the shipped packs"
rm -rf "$W/behavior_packs" "$W/resource_packs"
mkdir -p "$W/behavior_packs" "$W/resource_packs"
cp -r "$HOLLOW_OUT/Hollowtide_BP" "$W/behavior_packs/"; cp -r "$HOLLOW_OUT/Hollowtide_RP" "$W/resource_packs/"
echo -n "Hollowtide: The Seabed" > "$W/levelname.txt"
(cd "$W"; rm -f "$S/seabed.mcworld"; python3 -m zipfile -c "$S/seabed.mcworld" ./*)
mkdir -p "$R/dist"; cp "$S/seabed.mcworld" "$R/dist/Hollowtide-Seabed.mcworld"; ls -la "$R/dist/Hollowtide-Seabed.mcworld"
