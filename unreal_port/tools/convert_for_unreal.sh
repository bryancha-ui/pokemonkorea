#!/usr/bin/env bash
# Convert the web game's GLB files (Draco meshes + WebP textures) into plain
# glTF binaries (uncompressed meshes, PNG textures) that Unreal's Interchange
# glTF importer reads without extra plugins.
#
#   unreal_port/tools/convert_for_unreal.sh <out_dir> <in.glb> [more.glb ...]
#
# Needs Node 18+. Uses @gltf-transform/cli v4 through npx (downloads once).
set -euo pipefail
OUT="$1"; shift
mkdir -p "$OUT"
GT=${GT:-"npx --yes @gltf-transform/cli@4"}
for IN in "$@"; do
  NAME=$(basename "$IN")
  TMP="$OUT/.tmp_$NAME"
  $GT copy "$IN" "$TMP" >/dev/null 2>&1            # decodes KHR_draco_mesh_compression
  $GT png "$TMP" "$OUT/$NAME" --formats "*" >/dev/null 2>&1   # WebP/AVIF -> PNG, drops EXT_texture_webp
  rm -f "$TMP"
  echo "ok  $NAME  $(du -h "$OUT/$NAME" | cut -f1)"
done
