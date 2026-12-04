REPORT="latency-ping-evidence-$(date +%Y%m%d-%H%M%S).txt"

{
  echo "NERVENET - LATENCY AND PACKET LOSS TEST"
  echo "Date: $(date -Is)"
  echo "Source: PC2"
  echo "Destination: PC1 (172.20.20.3)"
  echo
  docker exec clab-nervnet-lab-pc2 ping -c 30 172.20.20.3
} 2>&1 | tee "$REPORT"

echo "Saved: $REPORT"