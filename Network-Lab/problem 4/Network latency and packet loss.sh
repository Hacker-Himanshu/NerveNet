
bash <<'NERVENET'
set -Eeuo pipefail

echo "========== NERVENET: DEVICE DISCOVERY =========="

mapfile -t DEVICES < <(docker ps --format '{{.Names}}' | grep '^clab-' || true)

if ((${#DEVICES[@]} == 0)); then
  echo "ERROR: No running Containerlab devices found."
  exit 1
fi

printf "\nDiscovered devices:\n"
for i in "${!DEVICES[@]}"; do
  printf "  %d. %s\n" "$((i+1))" "${DEVICES[$i]}"
done

# Prefer PC1, otherwise use the first discovered device.
CONTAINER=""
for d in "${DEVICES[@]}"; do
  if [[ "$d" == *"pc1"* ]]; then CONTAINER="$d"; break; fi
done
[[ -n "$CONTAINER" ]] || CONTAINER="${DEVICES[0]}"

echo
echo "Selected device: $CONTAINER"
echo "Checking device capabilities..."

if ! docker exec "$CONTAINER" sh -lc 'command -v ip >/dev/null && command -v tc >/dev/null'; then
  echo "STOP: Selected device does not have both ip and tc."
  echo "No changes were made. Check another Linux lab device."
  exit 1
fi

if [[ "$(docker exec "$CONTAINER" id -u)" != "0" ]]; then
  echo "STOP: Device commands are not running as root."
  exit 1
fi

mapfile -t INTERFACES < <(
  docker exec "$CONTAINER" sh -lc \
  "ip -o link show | awk -F': ' '{print \$2}' | cut -d@ -f1 | grep -v '^lo$'"
)

if ((${#INTERFACES[@]} == 0)); then
  echo "STOP: No usable interfaces found."
  exit 1
fi

echo
echo "Available interfaces:"
printf '  %s\n' "${INTERFACES[@]}"

# Prefer eth0, otherwise choose the first non-loopback interface.
IFACE="eth0"
if ! printf '%s\n' "${INTERFACES[@]}" | grep -Fxq "$IFACE"; then
  IFACE="${INTERFACES[0]}"
fi

echo
echo "Selected interface: $IFACE"
echo "Current interface state:"
docker exec "$CONTAINER" ip -br link show dev "$IFACE"

echo
echo "Checking existing traffic-control rules..."
CURRENT_QDISC="$(docker exec "$CONTAINER" tc qdisc show dev "$IFACE")"
echo "$CURRENT_QDISC"

if ! echo "$CURRENT_QDISC" | grep -q '^qdisc noqueue .* root'; then
  echo "STOP: Existing root traffic-control rule detected."
  echo "Nothing was changed. Do not overwrite existing rules."
  exit 1
fi

echo
echo "Applying simulated network degradation..."
docker exec "$CONTAINER" tc qdisc add dev "$IFACE" root netem delay 200ms loss 5%

echo
echo "========== SIMULATION ACTIVE =========="
echo "Device: $CONTAINER"
echo "Interface: $IFACE"
echo "Added latency: 200 ms"
echo "Added packet loss: 5%"
echo
docker exec "$CONTAINER" tc qdisc show dev "$IFACE"

echo
echo "Now test connectivity from the OTHER PC."
echo "This affects traffic leaving the selected device."
echo
echo "RESTORE COMMAND:"
echo "docker exec $CONTAINER tc qdisc del dev $IFACE root"

# Save the selected device/interface for the evidence command.
printf '%s\n%s\n' "$CONTAINER" "$IFACE" > /tmp/nervnet-latency-target
NERVENET
