
sudo -v && bash <<'NERVNET'
set -Eeuo pipefail

LAB="$HOME/nervnet-problem1"
TOPO="$LAB/topology.yml"
LOG="$LAB/problem1-evidence.log"

mkdir -p "$LAB"
exec > >(tee "$LOG") 2>&1

echo "===== NERVNET PROBLEM 1: DEVICE DISCONNECTED ====="
date -Is

echo "[1/8] Checking Ubuntu prerequisites..."
sudo apt-get update -y
sudo apt-get install -y curl ca-certificates docker.io

sudo systemctl enable --now docker

if ! command -v containerlab >/dev/null 2>&1; then
    echo "Installing Containerlab..."
    curl -sL https://get.containerlab.dev | sudo -E bash
fi

echo "[2/8] Checking Docker..."
sudo docker info >/dev/null
sudo containerlab version

echo "[3/8] Creating simulated network topology..."

cat > "$TOPO" <<'YAML'
name: nervnet-p1
topology:
  nodes:
    pc1:
      kind: linux
      image: alpine:3.20
    pc2:
      kind: linux
      image: alpine:3.20
  links:
    - endpoints: ["pc1:eth1", "pc2:eth1"]
YAML

echo "[4/8] Creating the isolated network..."
sudo containerlab destroy -t "$TOPO" >/dev/null 2>&1 || true
sudo containerlab deploy -t "$TOPO"

C1="clab-nervnet-p1-pc1"
C2="clab-nervnet-p1-pc2"

echo "[5/8] Installing diagnostic tools inside simulated devices..."
sudo docker exec "$C1" apk add --no-cache iproute2 iputils traceroute
sudo docker exec "$C2" apk add --no-cache iproute2 iputils traceroute

echo "[6/8] Configuring and checking normal connectivity..."
sudo docker exec "$C1" ip addr add 10.10.1.1/24 dev eth1
sudo docker exec "$C2" ip addr add 10.10.1.2/24 dev eth1

sudo docker exec "$C1" ip link set eth1 up
sudo docker exec "$C2" ip link set eth1 up

echo "PC1 interface:"
sudo docker exec "$C1" ip -br addr show eth1
echo "PC2 interface:"
sudo docker exec "$C2" ip -br addr show eth1

echo "BASELINE PING:"
sudo docker exec "$C1" ping -c 3 10.10.1.2

echo "[7/8] SIMULATING DEVICE DISCONNECTION..."
echo "Bringing down PC1's virtual network interface..."
sudo docker exec "$C1" ip link set eth1 down

sudo docker exec "$C1" ip -br link show eth1

echo "Checking expected connection failure..."
if sudo docker exec "$C1" ping -c 3 -W 1 10.10.1.2; then
    echo "WARNING: Disconnection was not detected as expected."
else
    echo "PASS: Network disconnection detected."
fi

echo "[8/8] RESTORING THE NETWORK..."
sudo docker exec "$C1" ip link set eth1 up

echo "Checking restored interface..."
sudo docker exec "$C1" ip -br addr show eth1

echo "VERIFYING RECOVERY:"
sudo docker exec "$C1" ping -c 5 10.10.1.2

echo "Checking route..."
sudo docker exec "$C1" ip route

echo "===== PROBLEM 1 SIMULATION COMPLETE ====="
echo "Expected result: Device disconnected, fault detected, link restored."
echo "Evidence saved at: $LOG"
echo "Topology saved at: $TOPO"
NERVNET
