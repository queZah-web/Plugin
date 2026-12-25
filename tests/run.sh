#!/usr/bin/env bash
# usage: tests/run.sh <bedrock-server-dir> [seed] [--release]
# SUITE=core|world|arms|base|raid|sites|crew|trade picks the test file, PORT lets several servers run side by side.
# Boots a throwaway world. Default: gameplay tests. --release: only checks that the shipped packs load clean.
set -euo pipefail
S=$(realpath "$1"); SEED=${2:-7}; MODE=${3:-}
R=$(cd "$(dirname "$0")/.." && pwd); W="$S/worlds/hollowtest"
export HOLLOW_OUT="$S/packs_under_test"  # so several servers can be tested at once
PORT=${PORT:-19132}
rm -rf "$W" "$S"/development_*_packs/Hollowtide_*; mkdir -p "$W" "$S/development_behavior_packs" "$S/development_resource_packs"
if [ "$MODE" = --release ]; then python3 "$R/tools/build.py"; else python3 "$R/tools/build.py" --test; fi
cp -r "$HOLLOW_OUT/Hollowtide_BP" "$S/development_behavior_packs/"; cp -r "$HOLLOW_OUT/Hollowtide_RP" "$S/development_resource_packs/"
sed -i -E "s/^level-name=.*/level-name=hollowtest/; s/^level-seed=.*/level-seed=$SEED/; s/^online-mode=.*/online-mode=false/; s/^allow-list=.*/allow-list=false/; s/^enable-lan-visibility=.*/enable-lan-visibility=false/; s/^content-log-console-output-enabled=.*/content-log-console-output-enabled=true/; s/^view-distance=.*/view-distance=10/; s/^server-port=.*/server-port=$PORT/" "$S/server.properties"
boot() { # seconds, pattern that ends the run
  : > "$S/out.log"
  (cd "$S"; { for _ in $(seq "$1"); do sleep 1; grep -q "$2" out.log && break; done; echo stop; sleep 3; } | LD_LIBRARY_PATH=. timeout $(($1 + 30)) ./bedrock_server > out.log 2>&1) || true
}
boot 60 "Server started"
python3 - "$W" "$HOLLOW_OUT" "$MODE" <<'P'
import json, struct, sys
from pathlib import Path
w, r, mode = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
for k, d in (("behavior", "BP"), ("resource", "RP")):
    m = json.loads((r / f"Hollowtide_{d}/manifest.json").read_text())["header"]
    (w / f"world_{k}_packs.json").write_text(json.dumps([{"pack_id": m["uuid"], "version": m["version"]}]))
if mode != "--release":  # simulated players need the Beta APIs experiment
    f = w / "level.dat"; b = f.read_bytes(); body = b[8:]
    name = b"\x0a" + struct.pack("<H", 11) + b"experiments"
    tag = lambda n: b"\x01" + struct.pack("<H", len(n)) + n + b"\x01"
    flags = tag(b"gametest") + tag(b"experiments_ever_used") + tag(b"saved_with_toggled_experiments")
    i = body.find(name)
    if i >= 0:
        i += len(name); j = body.index(b"\x00", i) if body[i] == 0 else i
        while body[j] == 1:
            j += 3 + struct.unpack("<H", body[j + 1:j + 3])[0] + 1
        body = body[:i] + flags + body[j:]
    else:
        body = body[:3] + name + flags + b"\x00" + body[3:]
    f.write_bytes(b[:4] + struct.pack("<I", len(body)) + body)
P
if [ "$MODE" = --release ]; then boot 12 "never-matches"; else boot 150 "T\] DONE"; fi
grep -E "\[T\]|ERROR|WARN|Pack Stack|Version" "$S/out.log" | grep -v "\[MAP\]\|\[IDS\]" | sed -E 's/^\[[^ ]+ [^ ]+ //' | sort -u || true
