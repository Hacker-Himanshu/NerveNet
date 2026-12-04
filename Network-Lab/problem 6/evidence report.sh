
OUT="/tmp/nervnet-problem6"

{
  echo "========================================"
  echo "NERVNET - PROBLEM 6 EVIDENCE REPORT"
  echo "========================================"
  echo "Generated: $(date -Is)"
  echo
  echo "CORE DEVICE: CORE-SW-01"
  echo "AFFECTED DEVICES: 6"
  echo "TOTAL ALERTS: $(tail -n +2 "$OUT/alerts.tsv" | wc -l)"
  echo "ROOT-CAUSE CANDIDATE: CORE-SW-01"
  echo
  echo "===== ALERT RECORDS ====="
  cat "$OUT/alerts.tsv"
  echo
  echo "===== CONNECTIVITY DURING FAILURE ====="

  for i in {1..6}; do
    EDGE=$(printf "nervnet-storm-edge-%02d" "$i")
    if docker exec "$EDGE" ping -c 1 -W 1 "10.88.$i.10" >/dev/null 2>&1; then
      echo "$EDGE: REACHABLE"
    else
      echo "$EDGE: UNREACHABLE"
    fi
  done

  echo
  echo "===== ROOT CAUSE ====="
  cat "$OUT/root-cause-report.txt"

} | tee "$OUT/full-evidence-report.txt"

echo
echo "Evidence saved at: $OUT/full-evidence-report.txt"
