
set -e

echo "===== NERVNET PROBLEM 6 RECOVERY ====="

CORE="nervnet-storm-core"

for i in {1..6}; do
  NET="nervnet-storm-net-$i"
  EDGE=$(printf "nervnet-storm-edge-%02d" "$i")

  echo "Restoring CORE-SW-01 connection: $EDGE"

  docker network connect \
    --ip "10.88.$i.10" \
    "$NET" "$CORE"

  if docker exec "$EDGE" ping -c 2 -W 2 "10.88.$i.10" >/dev/null; then
    echo "$EDGE: RECOVERED"
  else
    echo "$EDGE: RECOVERY FAILED"
    exit 1
  fi
done

echo
echo "===== FINAL RECOVERY REPORT ====="

{
  echo "Recovery timestamp: $(date -Is)"
  echo "Core: CORE-SW-01"
  echo "Devices recovered: 6"
  echo "Verification: Successful ping from all six edge devices"
  echo "Result: RECOVERED"
} | tee /tmp/nervnet-problem6/recovery.txt

echo
echo "ALL SIX DEVICES RECOVERED SUCCESSFULLY"
