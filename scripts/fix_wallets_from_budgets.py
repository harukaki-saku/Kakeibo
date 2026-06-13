"""Create wallet master entries from wallet budgets table."""
import sys
from datetime import datetime, timezone
from pathlib import Path

import boto3

sys.path.insert(0, str(Path(__file__).resolve().parent))
from env_local import load_env_local

dynamodb = boto3.resource("dynamodb", region_name="ap-northeast-1")
wallets_table = dynamodb.Table("kakeibo-wallets")
budget_table = dynamodb.Table("kakeibo-wallet-budgets")

user_id = sys.argv[1] if len(sys.argv) > 1 else load_env_local().get("USER_ID")
if not user_id:
    raise SystemExit("Usage: python fix_wallets_from_budgets.py [user_id]  (or set USER_ID in .env.local)")
now = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")

# Get wallet budgets for this user
response = budget_table.scan()
budgets = [i for i in response.get("Items", []) if i.get("userId") == user_id]

# Get existing wallets for this user
response = wallets_table.scan()
existing = [i for i in response.get("Items", []) if i.get("userId") == user_id]
existing_ids = {i["walletId"] for i in existing}

# Delete all existing wallets for this user (clean slate)
print("Cleaning existing wallets...")
with wallets_table.batch_writer() as batch:
    for item in existing:
        batch.delete_item(Key={"userId": item["userId"], "walletId": item["walletId"]})
print(f"Deleted {len(existing)} existing wallets")

# Collect unique wallets from budgets
unique_wallets = {}
for b in budgets:
    wid = b.get("walletId")
    wname = b.get("walletName", "")
    if wid and wid not in unique_wallets:
        unique_wallets[wid] = wname

print(f"\nCreating {len(unique_wallets)} wallets from budget data:")
sort_order = 0
for wid, name in unique_wallets.items():
    wallets_table.put_item(Item={
        "userId": user_id,
        "walletId": wid,
        "name": name,
        "initialBalance": 0,
        "icon": "wallet",
        "iconColor": "#64748b",
        "iconText": name[:1] if name else "?",
        "sortOrder": sort_order,
        "createdAt": now,
        "updatedAt": now,
    })
    print(f"  {name}")
    sort_order += 1

print("\nDone!")
