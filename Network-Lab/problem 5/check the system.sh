
cd /home/srinivas/nervnet-lab || exit 1

echo "===== ORIGINAL NERVNET TOPOLOGY ====="
cat topology.clab.yml

echo
echo "===== CONTAINERLAB STATUS ====="
containerlab inspect -t ./topology.clab.yml

echo
echo "===== ALL RUNNING DEVICES ====="
docker ps --format 'table {{.Names}}\t{{.Status}}'
