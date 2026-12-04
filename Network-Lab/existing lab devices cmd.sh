echo "=== TOPOLOGY ==="; cat topology.clab.yml; echo "=== RUNNING NODES ==="; sudo containerlab inspect -t topology.clab.yml; echo "=== NODE IP DATA ==="; cat clab-nervnet-lab/topology-data.json



#==============for problem 4 =========================

echo "========== NERVENET LAB DEVICE DISCOVERY ==========";
echo;
echo "1. CONTAINERLAB TOPOLOGY";
if [ -f topology.clab.yml ]; then cat topology.clab.yml; else echo "topology.clab.yml not found in current folder"; fi;
echo;
echo "2. RUNNING LAB DEVICES";
docker ps --filter "name=clab-" --format "table {{.Names}}\t{{.Image}}\t{{.Status}}";
echo;
echo "3. DEVICE NETWORK DETAILS";
for c in $(docker ps --filter "name=clab-" --format '{{.Names}}'); do
  echo;
  echo "----- DEVICE: $c -----";
  docker inspect -f 'Image: {{.Config.Image}}' "$c";
  docker exec "$c" sh -c 'echo "-- Interfaces --"; ip -br link 2>/dev/null; echo "-- IP addresses --"; ip -br addr 2>/dev/null' 2>&1 || echo "Linux interface commands unavailable on this device";
done;
echo;
echo "========== DISCOVERY COMPLETE — NO CHANGES MADE =========="