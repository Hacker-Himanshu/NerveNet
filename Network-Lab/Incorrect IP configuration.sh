
sudo bash <<'NERVNET'
set -Eeuo pipefail

echo "=========================================="
echo " NERVNET - INCORRECT IP CONFIG SIMULATION"
echo "=========================================="

# 1. Check and install only missing requirements
MISSING=()

command -v ip >/dev/null 2>&1 || MISSING+=(iproute2)
command -v ping >/dev/null 2>&1 || MISSING+=(iputils-ping)
command -v traceroute >/dev/null 2>&1 || MISSING+=(traceroute)

if ((${#MISSING[@]})); then
    echo "[SETUP] Installing missing packages: ${MISSING[*]}"
    apt-get update
    apt-get install -y "${MISSING[@]}"
else
    echo "[SETUP] All required packages already installed. Skipping."
fi

# 2. Check that temporary lab names are available
CLIENT="nervnet-ip-client"
SERVER="nervnet-ip-server"

if ip netns list | awk '{print $1}' | grep -qx "$CLIENT" ||
   ip netns list | awk '{print $1}' | grep -qx "$SERVER"; then
    echo "[ERROR] A NerveNet lab namespace already exists."
    echo "Stopping to protect an existing simulation."
    exit 1
fi

cleanup() {
    echo ""
    echo "[CLEANUP] Removing temporary simulation..."
    ip netns del "$CLIENT" 2>/dev/null || true
    ip netns del "$SERVER" 2>/dev/null || true
    echo "[CLEANUP] Temporary devices and virtual links removed."
}

trap cleanup EXIT

# 3. Create two isolated simulated devices
echo ""
echo "[LAB] Creating two simulated network devices..."

ip netns add "$CLIENT"
ip netns add "$SERVER"

# Create a virtual cable between them
ip link add nv-client type veth peer name nv-server

ip link set nv-client netns "$CLIENT"
ip link set nv-server netns "$SERVER"

ip -n "$CLIENT" link set nv-client name eth0
ip -n "$SERVER" link set nv-server name eth0

ip -n "$CLIENT" link set lo up
ip -n "$SERVER" link set lo up

ip -n "$CLIENT" link set eth0 up
ip -n "$SERVER" link set eth0 up

# 4. Configure the healthy network
echo ""
echo "[BASELINE] Applying correct IP configuration..."

ip -n "$CLIENT" addr add 10.10.10.10/24 dev eth0
ip -n "$SERVER" addr add 10.10.10.20/24 dev eth0

echo "Client: 10.10.10.10/24"
echo "Server: 10.10.10.20/24"

echo ""
echo "[BASELINE] Checking connectivity..."

ip netns exec "$CLIENT" ping -c 3 -W 1 10.10.10.20

# 5. Inject incorrect IP configuration
echo ""
echo "[FAULT] Introducing incorrect client IP..."

ip -n "$CLIENT" addr flush dev eth0
ip -n "$CLIENT" addr add 192.0.2.10/24 dev eth0

echo "Incorrect client IP: 192.0.2.10/24"
echo "Expected server IP:  10.10.10.20/24"

# 6. Diagnose the problem and collect evidence
echo ""
echo "[DIAGNOSIS] Device IP configuration:"
ip -n "$CLIENT" -br addr
ip -n "$SERVER" -br addr

echo ""
echo "[DIAGNOSIS] Client routing table:"
ip -n "$CLIENT" route

echo ""
echo "[DIAGNOSIS] Testing communication..."

if ip netns exec "$CLIENT" ping -c 2 -W 1 10.10.10.20; then
    echo "[WARNING] Unexpected connectivity. Review the test."
else
    echo "[DETECTED] Incorrect IP configuration caused connectivity failure."
fi

# 7. Restore the correct IP configuration
echo ""
echo "[REPAIR] Restoring approved client IP..."

ip -n "$CLIENT" addr flush dev eth0
ip -n "$CLIENT" addr add 10.10.10.10/24 dev eth0

# 8. Verify recovery
echo ""
echo "[VERIFICATION] Checking restored IP..."

ip -n "$CLIENT" -br addr

echo ""
echo "[VERIFICATION] Testing connectivity again..."

if ip netns exec "$CLIENT" ping -c 4 -W 1 10.10.10.20; then
    echo "[SUCCESS] Network communication restored."
else
    echo "[FAILURE] Recovery verification failed."
    exit 1
fi

echo ""
echo "[VERIFICATION] Route information:"
ip -n "$CLIENT" route

echo ""
echo "[VERIFICATION] Trace route:"
ip netns exec "$CLIENT" traceroute -n -m 3 -w 1 10.10.10.20 || true

echo ""
echo "=========================================="
echo " NERVNET SIMULATION COMPLETED"
echo " Fault detected: Incorrect IP"
echo " Repair: Correct IP restored"
echo " Connectivity: Verified"
echo "=========================================="

NERVNET
