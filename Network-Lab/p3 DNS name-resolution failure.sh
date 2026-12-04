
bash -lc '
set -eu

ID=$(date +%s)
NET="nervnet-dns-$ID"
DNS="${NET}-server"
PC1="${NET}-pc1"
PC2="${NET}-pc2"
DIR=$(mktemp -d)

cleanup() {
  docker rm -f "$PC1" "$PC2" "$DNS" >/dev/null 2>&1 || true
  docker network rm "$NET" >/dev/null 2>&1 || true
  rm -rf "$DIR"
}
trap cleanup EXIT

echo "=== Creating isolated DNS network ==="
docker network create "$NET"

cat > "$DIR/Corefile" <<EOF
.:53 {
    hosts {
        10.10.10.10 app.lab.test
        fallthrough
    }
    log
    errors
}
EOF

echo "=== Starting DNS server ==="
docker run -d --name "$DNS" --network "$NET" \
  -v "$DIR/Corefile:/etc/coredns/Corefile:ro" \
  coredns/coredns:1.11.3 -conf /etc/coredns/Corefile

sleep 3
DNSIP=$(docker inspect -f \
  "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}" "$DNS")

echo "DNS server IP: $DNSIP"

echo "=== Starting simulated PCs ==="
docker run -d --name "$PC1" --network "$NET" busybox:1.36 sleep 600
docker run -d --name "$PC2" --network "$NET" busybox:1.36 sleep 600

echo "=== TEST 1: DNS working ==="
docker exec "$PC1" nslookup app.lab.test "$DNSIP"
docker exec "$PC2" nslookup app.lab.test "$DNSIP"

echo "=== TEST 2: Simulating DNS failure ==="
docker stop "$DNS"

if docker exec "$PC1" nslookup -timeout=2 -retry=1 app.lab.test "$DNSIP"; then
  echo "Unexpected: DNS lookup succeeded"
else
  echo "DNS FAILURE DETECTED"
fi

echo "=== TEST 3: Recovering DNS ==="
docker start "$DNS"
sleep 3

docker exec "$PC1" nslookup app.lab.test "$DNSIP"
docker exec "$PC2" nslookup app.lab.test "$DNSIP"

echo "=== DNS SIMULATION SUCCESSFULLY COMPLETED ==="
'
