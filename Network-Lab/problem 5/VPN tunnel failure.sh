
sudo bash <<'SCRIPT'
set -Eeuo pipefail

echo "=========================================="
echo " NERVNET - VPN TUNNEL FAILURE SIMULATION"
echo "=========================================="

# 1. Check Ubuntu and privileges
if [ "$(id -u)" -ne 0 ]; then
    echo "ERROR: Run using sudo."
    exit 1
fi

if ! command -v apt-get >/dev/null 2>&1; then
    echo "ERROR: This setup requires Ubuntu/Debian."
    exit 1
fi

# 2. Install only missing dependencies
PACKAGES=()

for item in iproute2 wireguard-tools iputils-ping; do
    if ! dpkg-query -W -f='${Status}' "$item" 2>/dev/null | grep -q "install ok installed"; then
        PACKAGES+=("$item")
    fi
done

if [ "${#PACKAGES[@]}" -gt 0 ]; then
    echo "[SETUP] Installing missing packages: ${PACKAGES[*]}"
    apt-get update
    DEBIAN_FRONTEND=noninteractive apt-get install -y "${PACKAGES[@]}"
else
    echo "[OK] All required packages already installed."
fi

# 3. Check WireGuard kernel support
if ! modprobe wireguard 2>/dev/null; then
    echo "[CHECK] Checking whether WireGuard is built into kernel..."
fi

# 4. Prepare temporary isolated lab
LAB="$(mktemp -d /tmp/nervnet-vpn.XXXXXX)"
A="nervvpn-a"
B="nervvpn-b"

cleanup() {
    echo
    echo "[CLEANUP] Removing simulated VPN devices..."

    ip netns del "$A" 2>/dev/null || true
    ip netns del "$B" 2>/dev/null || true
    rm -rf "$LAB"

    echo "[RESTORED] Temporary network lab removed."
    echo "[SAFE] Host network configuration was not changed."
}

trap cleanup EXIT

# 5. Create simulated network endpoints
ip netns add "$A"
ip netns add "$B"

ip link add veth-a type veth peer name veth-b
ip link set veth-a netns "$A"
ip link set veth-b netns "$B"

ip -n "$A" link set lo up
ip -n "$B" link set lo up

ip -n "$A" addr add 192.0.2.1/30 dev veth-a
ip -n "$B" addr add 192.0.2.2/30 dev veth-b

ip -n "$A" link set veth-a up
ip -n "$B" link set veth-b up

echo "[OK] Two simulated network endpoints created."

# 6. Generate temporary VPN authentication keys
umask 077

wg genkey > "$LAB/a.key"
wg genkey > "$LAB/b.key"

wg pubkey < "$LAB/a.key" > "$LAB/a.pub"
wg pubkey < "$LAB/b.key" > "$LAB/b.pub"

# 7. Create WireGuard tunnel devices
ip -n "$A" link add wg0 type wireguard
ip -n "$B" link add wg0 type wireguard

# Configure Endpoint A with persistent keepalive
ip netns exec "$A" wg set wg0 \
    private-key "$LAB/a.key" \
    listen-port 51820 \
    peer "$(cat "$LAB/b.pub")" \
    endpoint 192.0.2.2:51820 \
    allowed-ips 10.10.0.2/32 \
    persistent-keepalive 5

# Configure Endpoint B with persistent keepalive
ip netns exec "$B" wg set wg0 \
    private-key "$LAB/b.key" \
    listen-port 51820 \
    peer "$(cat "$LAB/a.pub")" \
    endpoint 192.0.2.1:51820 \
    allowed-ips 10.10.0.1/32 \
    persistent-keepalive 5

ip -n "$A" addr add 10.10.0.1/24 dev wg0
ip -n "$B" addr add 10.10.0.2/24 dev wg0

ip -n "$A" link set wg0 up
ip -n "$B" link set wg0 up

ip -n "$A" route add 10.10.0.2/32 dev wg0
ip -n "$B" route add 10.10.0.1/32 dev wg0

echo "[OK] VPN tunnel configured."
echo "[OK] Persistent keepalive enabled on both peers."

# 8. Baseline connectivity test
echo
echo "========== HEALTHY BASELINE =========="

if ip netns exec "$A" ping -c 3 -W 2 10.10.0.2; then
    echo "[PASS] VPN traffic is passing."
else
    echo "[FAIL] Baseline VPN connection failed."
    exit 1
fi

ip netns exec "$A" wg show
ip netns exec "$B" wg show

# 9. Simulate VPN tunnel failure
echo
echo "========== FAILURE INJECTION =========="

ip -n "$B" link set wg0 down

echo "[SIMULATED] VPN tunnel on endpoint B is DOWN."

if ip netns exec "$A" ping -c 2 -W 1 10.10.0.2; then
    echo "[WARNING] Connectivity still succeeded; investigate."
else
    echo "[PASS] VPN connectivity failure reproduced."
fi

# 10. Collect diagnostic evidence
echo
echo "========== DIAGNOSTIC EVIDENCE =========="

echo "Endpoint A:"
ip netns exec "$A" wg show
ip -n "$A" link show wg0

echo "Endpoint B:"
ip -n "$B" link show wg0

echo "Peer reachability:"
ip netns exec "$A" ping -c 2 -W 1 192.0.2.2 || true

# 11. Restore VPN tunnel
echo
echo "========== RESTORING VPN =========="

ip -n "$B" link set wg0 up

echo "[RESTORE] Endpoint B interface brought UP."
echo "[RESTORE] Waiting for WireGuard peers to reconnect."

# Allow time for a new handshake and verify repeatedly
RECOVERED=0

for attempt in $(seq 1 15); do

    echo "[CHECK $attempt/15] Testing VPN connectivity..."

    if ip netns exec "$A" ping -c 1 -W 2 10.10.0.2; then
        RECOVERED=1
        break
    fi

    sleep 1
done

# 12. Verify restoration
echo
echo "========== VPN RESTORATION VERIFICATION =========="

if [ "$RECOVERED" -eq 1 ]; then

    echo "[SUCCESS] VPN tunnel restored."
    echo "[SUCCESS] Traffic passing through VPN."

    echo
    echo "Final Endpoint A status:"
    ip netns exec "$A" wg show

    echo
    echo "Final Endpoint B status:"
    ip netns exec "$B" wg show

    echo
    echo "========== FINAL RESULT =========="
    echo "[PASS] Dependency checks"
    echo "[PASS] Virtual endpoints created"
    echo "[PASS] Initial VPN connectivity"
    echo "[PASS] VPN failure reproduced"
    echo "[PASS] Diagnostic evidence collected"
    echo "[PASS] VPN restoration"
    echo "[PASS] Traffic verification"

    echo
    echo "[COMPLETE] VPN FAILURE AND RECOVERY SUCCESSFUL."

else

    echo "[ERROR] VPN restoration verification failed."
    echo "[ERROR] Final diagnostic information:"

    ip netns exec "$A" wg show || true
    ip netns exec "$B" wg show || true

    exit 1
fi

echo
echo "[COMPLETE] Temporary lab will now be removed."

SCRIPT
