bash <<'NERVNET'
set -Eeuo pipefail

echo "================================================"
echo "       NERVENET - PROBLEM 1"
echo "       DEVICE DISCONNECTED FROM NETWORK"
echo "================================================"

# STEP 1: SYSTEM DISCOVERY
echo
echo "STEP 1: IDENTIFYING YOUR SYSTEM"

if ! command -v docker >/dev/null 2>&1; then
    echo "ERROR: Docker is not installed or unavailable."
    exit 1
fi

if ! docker info >/dev/null 2>&1; then
    echo "ERROR: Docker Desktop is not running."
    exit 1
fi

echo "Docker: RUNNING"
echo "Environment: $(uname -s)"
echo "Working directory: $(pwd)"

echo
echo "Existing lab devices:"
docker ps -a --format 'table {{.Names}}\t{{.Status}}' |
    grep -E 'NAMES|clab-nervnet-lab-pc[12]|nervnet-storm|nervnet-vpn' || true

# STEP 2: CREATE AN ISOLATED SIMULATION
echo
echo "STEP 2: PREPARING A SEPARATE TEST NETWORK"

TAG="$(date +%Y%m%d%H%M%S)"
NET="nervnet-p1-net-$TAG"
PC1="nervnet-p1-pc1-$TAG"
PC2="nervnet-p1-pc2-$TAG"
REPORT="$HOME/nervnet-problem1-evidence-$TAG.txt"
IMAGE="wbitt/network-multitool:latest"

CONNECTED=0

cleanup() {
    if [ "$CONNECTED" -eq 0 ]; then
        echo "Safety check: attempting to restore PC2..."
        docker network connect --ip 192.168.50.20 "$NET" "$PC2" \
            >/dev/null 2>&1 || true
    fi
}
trap cleanup EXIT

if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
    echo "Downloading required simulation image..."
    docker pull "$IMAGE"
fi

docker network create \
    --subnet 192.168.50.0/24 "$NET" >/dev/null

docker run -d --name "$PC1" \
    --network "$NET" --ip 192.168.50.10 \
    "$IMAGE" sleep infinity >/dev/null

docker run -d --name "$PC2" \
    --network "$NET" --ip 192.168.50.20 \
    "$IMAGE" sleep infinity >/dev/null

echo "Temporary PC1: $PC1"
echo "Temporary PC2: $PC2"
echo "Isolated network: $NET"

# STEP 3: BASELINE
echo
echo "STEP 3: CHECKING NORMAL CONNECTIVITY"

docker exec "$PC1" ping -c 3 -W 2 192.168.50.20

# STEP 4: INJECT FAULT
echo
echo "STEP 4: DISCONNECTING PC2 FROM NETWORK"

docker network disconnect "$NET" "$PC2"
echo "FAULT INJECTED: PC2 disconnected."

# STEP 5: VERIFY FAILURE
echo
echo "STEP 5: CHECKING FAILED CONNECTIVITY"

if docker exec "$PC1" ping -c 2 -W 1 192.168.50.20; then
    echo "ERROR: PC2 is still reachable. Fault verification failed."
    exit 1
else
    echo "CONFIRMED: PC1 cannot reach disconnected PC2."
fi

# STEP 6: EVIDENCE
echo
echo "STEP 6: SAVING EVIDENCE"

{
    echo "NERVENET PROBLEM 1 - DEVICE DISCONNECTED"
    date
    echo "Environment: Isolated Docker simulation"
    echo "PC1: $PC1 (192.168.50.10)"
    echo "PC2: $PC2 (192.168.50.20)"
    echo "Network: $NET"
    echo "Fault: PC2 disconnected from network"
    echo "Failure verification: PC1 cannot reach PC2"
} | tee "$REPORT"

# STEP 7: RECOVERY
echo
echo "STEP 7: RESTORING PC2"

docker network connect --ip 192.168.50.20 "$NET" "$PC2"
CONNECTED=1

echo
echo "STEP 8: VERIFYING RECOVERY"

docker exec "$PC1" ping -c 3 -W 2 192.168.50.20

echo
echo "================================================"
echo "       PROBLEM 1 COMPLETED SUCCESSFULLY"
echo "================================================"
echo "Baseline: PASSED"
echo "Disconnection: VERIFIED"
echo "Recovery: VERIFIED"
echo "Evidence: $REPORT"
echo
echo "Original Containerlab devices: UNTOUCHED"
echo "Problem 2-6 resources: UNTOUCHED"
echo "Temporary simulation containers are retained."
echo "================================================"

trap - EXIT
NERVNET