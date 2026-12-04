
PC1=clab-nervnet-lab-pc1
PC2=clab-nervnet-lab-pc2
EVIDENCE=problem2_ip_evidence.txt

echo "===== 1. CONFIGURING CORRECT IPs ====="
docker exec "$PC1" sh -c 'ip link set eth1 up; ip addr flush dev eth1; ip addr add 192.168.1.10/24 dev eth1'
docker exec "$PC2" sh -c 'ip link set eth1 up; ip addr flush dev eth1; ip addr add 192.168.1.20/24 dev eth1'

echo "===== 2. BASELINE CONNECTIVITY ====="
docker exec "$PC1" ping -c 3 -W 2 192.168.1.20

echo "===== 3. INJECTING WRONG IP ====="
docker exec "$PC2" sh -c 'ip addr flush dev eth1; ip addr add 192.168.2.20/24 dev eth1'

echo "===== 4. DIAGNOSING FAILURE ====="
docker exec "$PC2" ip -br addr show eth1
if docker exec "$PC1" ping -c 3 -W 2 192.168.1.20; then
  echo "Unexpected: old destination still reachable"
else
  echo "CONFIRMED: incorrect IP caused connectivity failure"
fi

echo "===== 5. SAVING EVIDENCE ====="
{
  echo "Problem: INCORRECT_IP_CONFIGURATION"
  echo "PC1: 192.168.1.10/24"
  echo "PC2 fault IP: 192.168.2.20/24"
  docker exec "$PC2" ip -br addr show eth1
  date -Is
} | tee "$EVIDENCE"

echo "===== 6. RESTORING CORRECT IP ====="
docker exec "$PC2" sh -c 'ip addr flush dev eth1; ip addr add 192.168.1.20/24 dev eth1'

echo "===== 7. VERIFYING RECOVERY ====="
docker exec "$PC1" ping -c 3 -W 2 192.168.1.20

echo "===== DEMONSTRATION COMPLETE ====="
echo "Evidence saved in $EVIDENCE"
