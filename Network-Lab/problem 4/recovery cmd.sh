

bash <<'NERVENET'
set -Eeuo pipefail

TARGET_FILE="/tmp/nervnet-latency-target"

echo "========== NERVENET: NETWORK RECOVERY =========="

if [[ ! -f "$TARGET_FILE" ]]; then
  echo "ERROR: Simulation target information not found."
  exit 1
fi

mapfile -t TARGET < "$TARGET_FILE"
CONTAINER="${TARGET[0]}"
IFACE="${TARGET[1]}"

echo "Device: $CONTAINER"
echo "Interface: $IFACE"

if ! docker inspect "$CONTAINER" >/dev/null 2>&1; then
  echo "ERROR: Device is not available."
  exit 1
fi

echo
echo "Checking current traffic-control rule..."
CURRENT=$(docker exec "$CONTAINER" tc qdisc show dev "$IFACE")
echo "$CURRENT"

if ! echo "$CURRENT" | grep -q 'qdisc netem .*root.*delay 200ms.*loss 5%'; then
  echo "STOP: Expected simulation rule not found."
  echo "No changes made."
  exit 1
fi

echo
echo "Removing simulated latency and packet loss..."
docker exec "$CONTAINER" tc qdisc del dev "$IFACE" root

echo
echo "========== VERIFYING RECOVERY =========="

docker exec "$CONTAINER" tc qdisc show dev "$IFACE"
docker exec "$CONTAINER" ip -br link show dev "$IFACE"

echo
echo "========== CONNECTIVITY TEST =========="

PC2="clab-nervnet-lab-pc2"
IP=$(docker exec "$CONTAINER" sh -lc "hostname -i | awk '{print \$1}'")

docker exec "$PC2" ping -c 5 "$IP"

echo
echo "========== DEVICE STATUS =========="
docker ps --format 'table {{.Names}}\t{{.Status}}'

echo
echo "RECOVERY COMMAND COMPLETED."
echo "The added latency and packet-loss rule has been removed."
NERVENET
