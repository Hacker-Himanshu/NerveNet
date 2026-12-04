bash <<'EOF'
echo "========== 1. CONTAINERLAB TOPOLOGY =========="
if [ -f topology.clab.yml ]; then
  cat topology.clab.yml
else
  echo "topology.clab.yml not found in this folder"
fi

echo
echo "========== 2. CONTAINERLAB DEVICES =========="
if command -v containerlab >/dev/null 2>&1; then
  containerlab inspect -t topology.clab.yml 2>&1
else
  echo "Containerlab command not found"
fi

echo
echo "========== 3. RUNNING DOCKER DEVICES =========="
docker ps --format 'Name: {{.Names}} | Image: {{.Image}} | Status: {{.Status}}'

echo
echo "========== 4. DEVICE INTERFACES AND VPN DETAILS =========="
for id in $(docker ps -q); do
  name=$(docker inspect --format '{{.Name}}' "$id" | sed 's#^/##')
  echo
  echo "----- DEVICE: $name -----"
  docker exec "$id" sh -c '
    echo "Interfaces:"
    ip -br addr 2>/dev/null || true
    echo "Routes:"
    ip route 2>/dev/null || true
    echo "VPN tools:"
    command -v wg 2>/dev/null || true
    command -v ipsec 2>/dev/null || true
    command -v openvpn 2>/dev/null || true
    echo "Possible VPN processes:"
    ps 2>/dev/null | grep -Ei "wireguard|strongswan|charon|openvpn" | grep -v grep || true
  ' 2>&1
done

echo
echo "========== DISCOVERY COMPLETE =========="
echo "This command only reads information. It does not change device configurations."
EOF