#!/bin/bash
# Runs every Lift Log test and prints PASS/FAIL counts per suite. Usage: bash tests/run_all.sh [suite...]
cd "$(dirname "$0")/.."
export LL_EXPECT=$(grep -oP "const VERSION = '\K[\d.]+" app/app.js)
PORT=8931
if ! curl -s -o /dev/null http://127.0.0.1:$PORT/; then (cd app && python3 -m http.server $PORT >/tmp/ll-http.log 2>&1 &); sleep 1; fi
SUITES=${@:-unit e2e e2e_v040 e2e_v100 e2e_v101 e2e_v102 e2e_v103 e2e_v104 e2e_v110 e2e_v200 e2e_v210 e2e_v220 e2e_v230 e2e_v240 e2e_v250 e2e_v300 e2e_v310 e2e_v311 e2e_v320 e2e_v330 e2e_v331 e2e_v332 e2e_v333 e2e_v334 e2e_v335 e2e_v340 e2e_v342 e2e_v350 e2e_v353 e2e_v360 e2e_v361 e2e_v362 robust_test}
mkdir -p /tmp/lltests
for s in $SUITES; do
  if [ "$s" = unit ]; then node --test tests/core.test.js tests/core_v110.test.js tests/core_v200.test.js tests/core_v210.test.js tests/core_v220.test.js tests/core_v230.test.js tests/core_v250.test.js tests/core_v300.test.js tests/core_v310.test.js tests/core_v330.test.js tests/core_v332.test.js tests/core_v342.test.js tests/ai_v350.test.js >/tmp/lltests/unit.log 2>&1; rc=$?; p=$(grep -oP '^ℹ pass \K\d+' /tmp/lltests/unit.log); f=$(grep -oP '^ℹ fail \K\d+' /tmp/lltests/unit.log);
  else timeout 900 python3 tests/$s.py >/tmp/lltests/$s.log 2>&1; rc=$?; p=$(grep -c '^PASS' /tmp/lltests/$s.log); f=$(grep -c '^FAIL' /tmp/lltests/$s.log); fi
  echo "$s: pass=$p fail=$f exit=$rc"
done
