
#!/usr/bin/env bash
set -euo pipefail

IMAGE="nervnet-wg-demo:local"
CORE="nervnet-storm-core"
OUT="/tmp/nervnet-problem6"

echo "===== CLEANING INCOMPLETE PROBLEM 6 SETUP ====="

docker rm -f "$CORE" 2>/dev/null || true
docker network rm nervnet-storm-net-1 2>/dev/null || true

if [ -d "$OUT" ]; then
  rmdir "$OUT" || {
    echo "Evidence directory is not empty. Stopping to protect files."
    exit 1
  }
fi

for i in {1..6}; do
  if docker container inspect "nervnet-storm-edge-$(printf '%02d' "$i")" >/dev/null 2>&1; then
    echo "Unexpected existing edge container. Stopping safely."
    exit 1
  fi
  if docker network inspect "nervnet-storm-net-$i" >/dev/null 2>&1; then
    echo "Unexpected existing demo network. Stopping safely."
    exit 1
  fi
done

docker image inspect "$IMAGE" >/dev/null
mkdir -p "$OUT"

echo
echo "===== DISCOVERING EXISTING DEVICES ====="
docker ps -a --format 'table {{.Names}}\t{{.Status}}'

echo
echo "===== CREATING CORE AND SIX EDGE DEVICES ====="

for i in {1..6}; do
  NET="nervnet-storm-net-$i"
  CORE_IP="10.88.$i.10"
  EDGE_IP="10.88.$i.20"
  EDGE=$(printf "nervnet-storm-edge-%02d" "$i")

  docker network create \
    --subnet "10.88.$i.0/24" \
    --label nervnet.demo=problem6 "$NET" >/dev/null

  if [ "$i" -eq 1 ]; then
    docker run -d \
      --name "$CORE" \
      --label nervnet.demo=problem6 \
      --network "$NET" \
      --ip "$CORE_IP" "$IMAGE" >/dev/null
  else
    docker network connect --ip "$CORE_IP" "$NET" "$CORE"
  fi

  docker run -d \
    --name "$EDGE" \
    --label nervnet.demo=problem6 \
    --network "$NET" \
    --ip "$EDGE_IP" "$IMAGE" >/dev/null

  echo "CORE-SW-01 <--> $EDGE created"
done

echo
echo "===== VERIFYING HEALTHY BASELINE ====="

for i in {1..6}; do
  EDGE=$(printf "nervnet-storm-edge-%02d" "$i")
  docker exec "$EDGE" ping -c 1 -W 2 "10.88.$i.10" >/dev/null
  echo "$EDGE: REACHABLE"
done

echo
echo "===== INJECTING CORE FAILURE ====="

for i in {1..6}; do
  docker network disconnect "nervnet-storm-net-$i" "$CORE"
done

echo "CORE-SW-01 disconnected from all six links."

echo
echo "===== GENERATING ALERT STORM ====="

ALERTS="$OUT/alerts.tsv"
printf 'timestamp\talert_id\tdevice\talert_type\troot_dependency\n' > "$ALERTS"

COUNT=0

for i in {1..6}; do
  EDGE=$(printf "nervnet-storm-edge-%02d" "$i")

  if docker exec "$EDGE" ping -c 1 -W 1 "10.88.$i.10" >/dev/null 2>&1; then
    echo "Unexpected connectivity. Stopping."
    exit 1
  fi

  echo "$EDGE: UPSTREAM UNREACHABLE"

  for repeat in {1..5}; do
    COUNT=$((COUNT + 1))
    printf '%s\tALERT-%03d\t%s\tUPSTREAM_UNREACHABLE\tCORE-SW-01\n' \
      "$(date -Is)" "$COUNT" "$EDGE" >> "$ALERTS"
  done
done

cat > "$OUT/root-cause-report.txt" <<EOF
NERVNET - PROBLEM 6
Network alert storm and root-cause detection

Core device: CORE-SW-01
Affected devices: 6
Total generated alerts: $COUNT
Root-cause candidate: CORE-SW-01
Reason: All six devices share the same upstream dependency.
Correlation result: $COUNT alerts grouped into one simulated incident.
Status: NEEDS ATTENTION - recovery pending.
Environment: Isolated Docker simulation.
EOF

echo
echo "===== SIMULATION SUCCESS ====="
cat "$OUT/root-cause-report.txt"

echo
echo "Evidence: $OUT"
echo "Core intentionally remains disconnected."
echo "Existing PC1 and PC2 were not modified."
