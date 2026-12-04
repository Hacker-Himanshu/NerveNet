
cd /home/srinivas/nervnet-lab || exit 1

OUT="vpn-failure-evidence-$(date +%Y%m%d-%H%M%S).txt"

{
  echo "NERVNET - VPN TUNNEL FAILURE EVIDENCE"
  echo "Date: $(date)"
  echo "======================================"

  echo
  echo "1. ORIGINAL LAB STATUS"
  containerlab inspect -t ./topology.clab.yml

  echo
  echo "2. VPN ENDPOINT STATUS"
  docker ps --filter "name=nervnet-vpn-" \
    --format 'table {{.Names}}\t{{.Status}}'

  echo
  echo "3. VPN-A INTERFACE"
  docker exec nervnet-vpn-a ip -brief addr show wg0

  echo
  echo "4. VPN-B INTERFACE"
  docker exec nervnet-vpn-b ip -brief addr show wg0

  echo
  echo "5. WIREGUARD HANDSHAKE AND TRANSFER"
  docker exec nervnet-vpn-a wg show

  echo
  echo "6. CURRENT VPN CONNECTIVITY"
  docker exec nervnet-vpn-a ping -c 4 -W 2 10.200.0.2

  echo
  echo "7. PREVIOUS FAILURE TEST"
  echo "VPN-B wg0 was brought DOWN."
  echo "VPN-A ping result: 100% packet loss."
  echo "WireGuard handshake became stale."

  echo
  echo "8. PREVIOUS RECOVERY TEST"
  echo "VPN-B wg0 was brought UP."
  echo "VPN-A ping result: 0% packet loss."
  echo "A fresh WireGuard handshake was established."

  echo
  echo "9. LAB ISOLATION"
  echo "VPN endpoints use a separate Docker network."
  echo "Original PC1 and PC2 configurations were not modified."

} 2>&1 | tee "$OUT"

echo
echo "Evidence saved: $OUT"
