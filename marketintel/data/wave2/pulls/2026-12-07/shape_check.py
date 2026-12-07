# shape signature of the unified site packs: type, row count, ordered key list per row, (platform,park_id,brand_id) identity, price fields
import json, hashlib, sys
from pathlib import Path
D = Path("/workspace/marketintel-dashboard/data")
PRICE = ("price_low","price_low_name","billing_interval","n_products","price_unit","price_monthly_equiv","revenue_unit","revenue_rollable","billing_model","lessons_per_month_assumed","term_days","term_months")
out = {}
for rel in ["sites_unified_v2.json","sites_unified_v2_enriched.json","wave2/sites_unified_v2.json","wave2/sites_unified_v2_enriched.json"]:
    s = json.loads((D/rel).read_text())
    keysets = {tuple(x.keys()) for x in s}
    h = lambda o: hashlib.md5(json.dumps(o, sort_keys=True).encode()).hexdigest()
    out[rel] = {"type": type(s).__name__, "n": len(s), "n_distinct_keysets": len(keysets),
                "keysets_md5": h(sorted(keysets)), "identity_md5": h([(x.get("platform"), str(x.get("park_id")), x.get("brand_id")) for x in s]),
                "price_md5": h([{k: x.get(k) for k in PRICE} for x in s]),
                "mygym_brand_ids": sorted({x.get("brand_id") for x in s if x.get("platform") == "mygym"}, key=str),
                "jr_brand_ids_all_jr_prefixed": all(str(x.get("brand_id")).startswith("jr_") for x in s if x.get("platform") == "jackrabbit"), "jr_brand_ids_md5": h(sorted(str(x.get("brand_id")) for x in s if x.get("platform") == "jackrabbit")),
                "n_zero_enrolled_null_cap_fresh": None}
print(json.dumps(out, indent=1))
