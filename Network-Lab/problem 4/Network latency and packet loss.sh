
sudo bash <<'SCRIPT'
set -Eeuo pipefail

echo "=========================================="
echo " NERVNET - LATENCY & PACKET LOSS LAB"
echo "=========================================="

# 1. Check Ubuntu
if [ ! -f /etc/os-release ] || ! grep -qi ubuntu /etc/os-release; then
    echo "ERROR: This script requires Ubuntu."
    exit 1
fi

# 2. Install only missing requirements
packages=(iproute2 iputils-ping traceroute mtr-tiny)
missing=()

for pkg in "${packages[@]}"; do
    if ! dpkg-query -W -f='${Status}' "$pkg" 2>/dev/null | grep -q "install ok installed"; then
        missing+=("$pkg")
    else
        echo "[EXISTS] $pkg - skipping installation"
    fi
done

if [ ${#missing[@]} -gt 0 ]; then
    echo "[INSTALL] Installing missing packages: ${missing[*]}"
    apt-get update
    DEBIAN_FRONTEND=noninteractive apt-get install -y "${missing[@]}"
fi

# 3. Cleanup function: always restore network
cleanup() {
    echo
    echo "=========================================="
    echo " RESTORING NETWORK TO NORMAL"
    echo "=========================================="

    ip netns del nerv-h1 2>/dev/null || true
    ip netns del nerv-r1 2>/dev/null || true
    ip netns del nerv-h2 2>/dev/null || true

    ip link del nerv-h1r 2>/dev/null || true
    ip link del nerv-r1h2 2>/dev/null || true

    echo "[RESTORED] Temporary network namespaces removed."
    echo "[RESTORED] Temporary virtual links removed."
    echo "[RESTORED] Simulated latency and packet loss removed."
    echo "[SAFE] Host network configuration was not modified."
}

trap cleanup EXIT

# 4. Remove leftovers from an earlier run
ip netns del nerv-h1 2>/dev/null || true
ip netns del nerv-r1 2>/dev/null || true
ip netns del nerv-h2 2>/dev/null || true
ip link del nerv-h1r 2>/dev/null || true
ip link del nerv-r1h2 2>/dev/null || true

# 5. Create three simulated network devices
echo
echo "[LAB] Creating virtual network..."

ip netns add nerv-h1
ip netns add nerv-r1
ip netns add nerv-h2

# Connect Host 1 to Router
ip link add nerv-h1r type veth peer name nerv-r1h
ip link set nerv-h1r netns nerv-h1
ip link set nerv-r1h netns nerv-r1

# Connect Router to Host 2
ip link add nerv-r1h2 type veth peer name nerv-h2r
ip link set nerv-r1h2 netns nerv-r1
ip link set nerv-h2r netns nerv-h2

# Configure Host 1
ip -n nerv-h1 link set nerv-h1r name eth0
ip -n nerv-h1 addr add 10.10.1.1/24 dev eth0
ip -n nerv-h1 link set eth0 up
ip -n nerv-h1 link set lo up
ip -n nerv-h1 route add default via 10.10.1.254

# Configure Router
ip -n nerv-r1 link set nerv-r1h name eth0
ip -n nerv-r1 link set nerv-r1h2 name eth1
ip -n nerv-r1 addr add 10.10.1.254/24 dev eth0
ip -n nerv-r1 addr add 10.10.2.254/24 dev eth1
ip -n nerv-r1 link set eth0 up
ip -n nerv-r1 link set eth1 up
ip -n nerv-r1 link set lo up
ip netns exec nerv-r1 sysctl -q -w net.ipv4.ip_forward=1

# Configure Host 2
ip -n nerv-h2 link set nerv-h2r name eth0
ip -n nerv-h2 addr add 10.10.2.2/24 dev eth0
ip -n nerv-h2 link set eth0 up
ip -n nerv-h2 link set lo up
ip -n nerv-h2 route add default via 10.10.2.254

echo "[OK] Three virtual devices created."

# 6. Record normal network behaviour
echo
echo "========== BASELINE TEST =========="
ip netns exec nerv-h1 ping -c 5 -W 2 10.10.2.2

# 7. Introduce network fault
echo
echo "========== INJECTING FAULT =========="
echo "Adding 120ms latency and 5% packet loss..."

ip netns exec nerv-r1 tc qdisc add dev eth1 root netem \
    delay 120ms loss 5%

# 8. Collect diagnostic evidence
echo
echo "========== FAULT DIAGNOSIS =========="

echo "--- PING RESULTS ---"
ip netns exec nerv-h1 ping -c 15 -W 3 10.10.2.2 || true

echo
echo "--- TRACEROUTE ---"
ip netns exec nerv-h1 traceroute -n -m 5 -w 1 10.10.2.2 || true

echo
echo "--- MTR REPORT ---"
ip netns exec nerv-h1 mtr -r -n -c 5 10.10.2.2 || true

echo
echo "--- ROUTER INTERFACE COUNTERS ---"
ip -n nerv-r1 -s link show eth1

echo
echo "--- QUEUE / FAULT STATISTICS ---"
ip netns exec nerv-r1 tc -s qdisc show dev eth1

# 9. Restore healthy network behaviour
echo
echo "========== REMOVING FAULT =========="
ip netns exec nerv-r1 tc qdisc del dev eth1 root

# 10. Verify recovery
echo
echo "========== RECOVERY VERIFICATION =========="
ip netns exec nerv-h1 ping -c 10 -W 2 10.10.2.2

echo
echo "[SUCCESS] Fault injection and recovery test completed."
echo "[INFO] Healthy connectivity was checked before cleanup."

SCRIPT
