
sudo bash <<'SCRIPT'
set -Eeuo pipefail

echo "=========================================="
echo " NERVNET - DNS FAILURE SIMULATION"
echo "=========================================="

# 1. Check operating system and permissions
if [ ! -f /etc/os-release ] || ! grep -qi ubuntu /etc/os-release; then
    echo "ERROR: This script requires Ubuntu."
    exit 1
fi

echo "[1/7] Checking Ubuntu requirements..."

# 2. Install only missing dependencies
MISSING=()
for tool in ip dnsmasq dig; do
    if ! command -v "$tool" >/dev/null 2>&1; then
        MISSING+=("$tool")
    fi
done

if [ ${#MISSING[@]} -gt 0 ]; then
    echo "Installing missing dependencies..."
    apt-get update
    apt-get install -y iproute2 dnsmasq-base dnsutils
else
    echo "All required tools already installed. Skipping installation."
fi

for tool in ip dnsmasq dig; do
    command -v "$tool" >/dev/null || {
        echo "ERROR: $tool is unavailable."
        exit 1
    }
done

# 3. Create isolated simulated devices
SERVER="nervnet-dns-server"
CLIENT="nervnet-dns-client"
DNS_PID=""

cleanup() {
    echo
    echo "[7/7] Restoring and cleaning simulation..."
    if [ -n "$DNS_PID" ]; then
        kill "$DNS_PID" 2>/dev/null || true
        wait "$DNS_PID" 2>/dev/null || true
    fi
    ip netns del "$CLIENT" 2>/dev/null || true
    ip netns del "$SERVER" 2>/dev/null || true
    echo "Temporary devices and connections removed."
    echo "Ubuntu host DNS and network settings were not changed."
    echo "NERVNET SIMULATION FINISHED."
}
trap cleanup EXIT

# Never overwrite existing namespaces
if ip netns list | grep -qw "$SERVER" ||
   ip netns list | grep -qw "$CLIENT"; then
    echo "ERROR: A simulation namespace already exists."
    echo "Please inspect it before running again."
    exit 1
fi

ip netns add "$SERVER"
ip netns add "$CLIENT"

# Create virtual Ethernet connection
ip link add veth-s type veth peer name veth-c
ip link set veth-s netns "$SERVER"
ip link set veth-c netns "$CLIENT"

ip -n "$SERVER" link set lo up
ip -n "$CLIENT" link set lo up

ip -n "$SERVER" addr add 10.77.0.1/24 dev veth-s
ip -n "$CLIENT" addr add 10.77.0.2/24 dev veth-c

ip -n "$SERVER" link set veth-s up
ip -n "$CLIENT" link set veth-c up

echo "[2/7] Simulated DNS server and client created."

# 4. Start isolated DNS server
start_dns() {
    ip netns exec "$SERVER" dnsmasq \
        --no-daemon \
        --no-resolv \
        --no-hosts \
        --bind-interfaces \
        --interface=veth-s \
        --listen-address=10.77.0.1 \
        --port=53 \
        --address=/app.lab.test/10.77.0.10 \
        --log-facility=- \
        >/tmp/nervnet-dnsmasq.log 2>&1 &
    DNS_PID=$!
    sleep 2

    if ! kill -0 "$DNS_PID" 2>/dev/null; then
        cat /tmp/nervnet-dnsmasq.log
        echo "ERROR: DNS server failed to start."
        return 1
    fi
}

echo "[3/7] Starting simulated DNS server..."
start_dns

# 5. Check healthy DNS baseline
echo
echo "[4/7] HEALTHY BASELINE TEST"

ip netns exec "$CLIENT" ping -c 1 -W 2 10.77.0.1

if ip netns exec "$CLIENT" dig +time=2 +tries=1 \
    @10.77.0.1 app.lab.test A | grep -q '10.77.0.10'; then
    echo "PASS: DNS name resolution works normally."
else
    echo "ERROR: Baseline DNS test failed."
    exit 1
fi

# 6. Deliberately simulate DNS failure
echo
echo "[5/7] INJECTING DNS FAILURE..."

kill "$DNS_PID"
wait "$DNS_PID" 2>/dev/null || true
DNS_PID=""
sleep 1

if ip netns exec "$CLIENT" dig +time=2 +tries=1 \
    @10.77.0.1 app.lab.test A >/dev/null 2>&1; then
    echo "ERROR: DNS failure was not reproduced."
    exit 1
else
    echo "EXPECTED FAILURE: DNS server unavailable."
    echo "Network link remains UP; DNS service is DOWN."
fi

# 7. Restore DNS and verify
echo
echo "[6/7] RESTORING DNS SERVICE..."

start_dns

if ip netns exec "$CLIENT" dig +time=2 +tries=1 \
    @10.77.0.1 app.lab.test A | grep -q '10.77.0.10'; then
    echo "SUCCESS: DNS name resolution restored."
else
    echo "ERROR: Recovery verification failed."
    exit 1
fi

echo
echo "========== FINAL RESULTS =========="
echo "Initial DNS:       WORKING"
echo "Injected failure:  DETECTED"
echo "Recovery:          SUCCESSFUL"
echo "Host connection:   UNTOUCHED"
echo "==================================="

SCRIPT
