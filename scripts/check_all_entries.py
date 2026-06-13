"""Check ALL entries for user (using scan, not just current month)."""
import sys
from collections import defaultdict
from pathlib import Path

import boto3

sys.path.insert(0, str(Path(__file__).resolve().parent))
from env_local import load_env_local

dynamodb = boto3.resource("dynamodb", region_name="ap-northeast-1")
table = dynamodb.Table("kakeibo-entries")

user_id = sys.argv[1] if len(sys.argv) > 1 else load_env_local().get("USER_ID")
if not user_id:
    raise SystemExit("Usage: python check_all_entries.py [user_id]  (or set USER_ID in .env.local)")

response = table.scan()
all_items = response.get("Items", [])
while "LastEvaluatedKey" in response:
    response = table.scan(ExclusiveStartKey=response["LastEvaluatedKey"])
    all_items.extend(response.get("Items", []))

items = [i for i in all_items if i.get("userId") == user_id]
print(f"User {user_id[:8]}... has {len(items)} entries (total in table: {len(all_items)})")

wallets = defaultdict(lambda: {"name": "", "count": 0, "latest": ""})
for item in items:
    wid = item.get("walletId", "")
    wname = item.get("walletName", "")
    created = item.get("createdAt", "")
    if wid:
        wallets[wid]["count"] += 1
        if created > wallets[wid]["latest"]:
            wallets[wid]["latest"] = created
            wallets[wid]["name"] = wname

print(f"\nWallets used in entries ({len(wallets)}):")
for wid, data in wallets.items():
    print(f"  {data['name']:25s} | id: {wid} | count: {data['count']}")

print("\n--- Wallet Budgets ---")
budget_table = dynamodb.Table("kakeibo-wallet-budgets")
response = budget_table.scan()
budgets = [i for i in response.get("Items", []) if i.get("userId") == user_id]
print(f"User has {len(budgets)} wallet budgets:")
for b in budgets:
    print(f"  {b.get('walletName', '?'):25s} | walletId: {b.get('walletId', '?')}")
