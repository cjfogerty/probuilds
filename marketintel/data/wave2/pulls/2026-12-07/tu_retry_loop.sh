#!/bin/bash
# Probe GoMotion getRegistrableClasses once every 30 min (one POST); on first success, resume the TU collector.
cd /workspace/marketintel-dashboard
L=data/wave2/pulls/2026-12-07/logs/tu_retry.log
for i in 1 2 3 4 5; do
  sleep 1800
  r=$(cd /workspace/marketintel_fetch && timeout 90 python3 - <<'PY'
import sys,json,urllib.request,urllib.error
sys.path.insert(0,'.')
import teamunify as tu
st,tree=tu.rpc('area','classRegService','getProgramTree',{})
p,s,_=tu.get_program_ids(tree) if isinstance(tree,dict) else ([],[],[])
h={"User-Agent":tu.UA,"Content-Type":"application/json","Accept":"application/json","X-Rio-Client":"JS","X-Rio-Entry":"marketingService.getRegistrableClasses","X-TU-Team":"area"}
req=urllib.request.Request(f"{tu.RPC}/marketingService/getRegistrableClasses",data=json.dumps({"progIds":p,"subProgIds":s}).encode(),headers=h,method="POST")
try:
    with urllib.request.urlopen(req,context=tu.CTX,timeout=60) as f: print("OK",f.status)
except urllib.error.HTTPError as e: print("HTTP",e.code)
except Exception as e: print("EXC",str(e)[:80])
PY
)
  echo "$(date '+%F %T %Z') probe $i: $r" >> $L
  if [[ "$r" == OK* ]]; then
    echo "$(date '+%F %T %Z') resuming collector" >> $L
    python3 scripts/enrollment_refresh_2026_12_07.py teamunify >> data/wave2/pulls/2026-12-07/logs/teamunify.retry.log 2>&1
    echo "$(date '+%F %T %Z') collector exit $?" >> $L
    exit 0
  fi
done
