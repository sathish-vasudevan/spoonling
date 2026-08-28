from pathlib import Path
import csv, json, sys
root=Path(__file__).resolve().parents[1]
order=list(csv.DictReader(open(root/'load_order.csv',encoding='utf-8-sig')))
errors=[]
for item in order:
    p=root/item['file_name']
    if not p.exists(): errors.append(f"Missing: {p.name}"); continue
    rows=list(csv.DictReader(open(p,encoding='utf-8-sig')))
    if len(rows)!=int(item['row_count']): errors.append(f"Row count mismatch {p.name}: {len(rows)} != {item['row_count']}")
print(json.dumps({'status':'PASS' if not errors else 'FAIL','errors':errors,'files_checked':len(order)},indent=2))
sys.exit(1 if errors else 0)
