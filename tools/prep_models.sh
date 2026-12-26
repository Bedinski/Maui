#!/usr/bin/env bash
# Shrinks the GreenParadise models for the web. Reads the originals, writes copies to public/models.
# usage: bash tools/prep_models.sh [lite]   (needs gltfpack; "lite" makes only the phone copies)
GP="${GLTFPACK:-/c/Stuffz/tools/gltfpack/gltfpack.exe}"; SRC="${SRC:-/c/Stuffz/GreenParadise/tropical_island}"; OUT="$(cd "$(dirname "$0")/.." && pwd)/public/models"
one(){ # path colorSize ratio
  n=$(basename "$1"); n=${n%.*}
  "$GP" -i "$1" -o "$OUT/$n.glb" -tw -tq 8 -tl color $2 -tl normal 512 -tl attrib 16 -si $3 -se 0.02 -vpf -vtf -vnf -kn >/dev/null 2>&1 || echo "FAIL $n"
  "$GP" -i "$1" -o "$OUT/${n}_far.glb" -tw -tq 2 -tl 16 -si 0.14 -se 0.2 -sa -vpf -vtf -vnf -kn >/dev/null 2>&1 || echo "FAIL far $n"
}
lite(){ # smaller copies for phones: half the picture size, about half the triangles
  n=$(basename "$1"); n=${n%.*}
  "$GP" -i "$1" -o "$OUT/lite/$n.glb" -tw -tq 7 -tl color $(($2 / 2)) -tl normal 256 -tl attrib 16 -si 0.42 -se 0.04 -vpf -vtf -vnf -kn >/dev/null 2>&1 || echo "FAIL lite $n"
}
mkdir -p "$OUT/lite"
export -f one lite; export GP OUT
{ for n in coral_brain coral_fan coral_staghorn coral_table reef_rock sponge_cluster; do echo "$SRC/models_src/$n.glb 1024 1"; done
  for n in barrel_sponge elkhorn_coral pillar_coral plate_coral giant_clam anemone_rock starfish conch_shell sunken_log sea_boulder driftwood_log driftwood_stump coconut_pile heliconia bromeliad bamboo_stumps mossy_boulder lichen_boulder vine_rock river_stones palm_frond_pile fallen_log; do echo "$SRC/props/$n.glb 512 1"; done
  for n in sunken_chest sunken_rowboat fire_pit firewood_stack hammock smoke_rack ship_anchor log_seats amphora_pile; do echo "$SRC/settlement/models/$n.glb 1024 1"; done
} > "$OUT/../../.models.txt"; LIST="$OUT/../../.models.txt"
[ "$1" = lite ] || xargs -P 8 -L 1 bash -c 'one "$0" "$1" "$2"' < "$LIST"
xargs -P 6 -L 1 bash -c 'lite "$0" "$1"' < "$LIST"; rm -f "$LIST"
RB="$SRC/creatures/villager_rb/villager_rb.glb"
"$GP" -i "$RB" -o "$OUT/lite/survivor.glb" -tw -tq 8 -tl color 1024 -tl normal 512 -tl attrib 128 -si 0.6 -se 0.01 -vpf -vtf -vnf -kn -km -af 30 -ar 16
"$GP" -i "$SRC/creatures/turtle/turtle.gltf" -o "$OUT/lite/turtle.glb" -tw -tq 8 -tl 512 -vpf -vtf -vnf -kn -km
[ "$1" = lite ] && exit 0
"$GP" -i "$SRC/creatures/villager_rb/villager_rb.glb" -o "$OUT/survivor.glb" -tw -tq 9 -tl color 2048 -tl normal 1024 -tl attrib 256 -vpf -vtf -vnf -kn -km -af 30 -ar 16
"$GP" -i "$SRC/creatures/turtle/turtle.gltf" -o "$OUT/turtle.glb" -tw -tq 9 -tl 1024 -vpf -vtf -vnf -kn -km
