"""Fix wallet master data - deduplicate and use correct names from entries."""
import boto3
from collections import defaultdict

dynamodb = boto3.resource("dynamodb", region_name="ap-northeast-1")
entries_table = dynamodb.Table("kakeibo-entries")
wallets_table = dynamodb.Table("kakeibo-wallets")

# 1. Scan all entries to find correct walletId -> walletName mapping
print("Scanning entries for wallet data...")
response = entries_table.scan()
items = response.get("Items", [])
while "LastEvaluatedKey" in response:
    response = entries_table.scan(ExclusiveStartKey=response["LastEvaluatedKey"])
    items.extend(response.get("Items", []))

print(f"Found {len(items)} entries")

# Build walletId -> {names with timestamps, userId}
wallet_data = defaultdict(lambda: {"entries": [], "userId": None})
for entry in items:
    wid = entry.get("walletId")
    wname = entry.get("walletName")
    uid = entry.get("userId")
    created = entry.get("createdAt", "")
    if wid and wname:
        wallet_data[wid]["entries"].append({"name": wname, "createdAt": created})
        wallet_data[wid]["userId"] = uid
    # Also check toWalletId
    twid = entry.get("toWalletId")
    twname = entry.get("toWalletName")
    if twid and twname:
        wallet_data[twid]["entries"].append({"name": twname, "createdAt": created})
        wallet_data[twid]["userId"] = uid

# Pick the most recent name for each walletId
correct_wallets = {}
for wid, data in wallet_data.items():
    if data["entries"]:
        latest = max(data["entries"], key=lambda x: x["createdAt"])
        correct_wallets[wid] = {"name": latest["name"], "userId": data["userId"]}

print(f"\nCorrect wallets from entries:")
for wid, info in correct_wallets.items():
    print(f"  {info['name']} (id: {wid[:8]}...)")

# 2. Delete all existing wallets
print("\nDeleting all existing wallets...")
response = wallets_table.scan()
existing = response.get("Items", [])
with wallets_table.batch_writer() as batch:
    for item in existing:
        batch.delete_item(Key={"userId": item["userId"], "walletId": item["walletId"]})
print(f"Deleted {len(existing)} items")

# 3. Insert correct wallets
from datetime import datetime, timezone
now = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")

print("\nInserting correct wallets...")
sort_order = 0
for wid, info in correct_wallets.items():
    wallets_table.put_item(Item={
        "userId": info["userId"],
        "walletId": wid,
        "name": info["name"],
        "initialBalance": 0,
        "icon": "wallet",
        "iconColor": "#64748b",
        "iconText": info["name"][:1],
        "sortOrder": sort_order,
        "createdAt": now,
        "updatedAt": now,
    })
    print(f"  Created: {info['name']}")
    sort_order += 1

print(f"\nDone. Created {len(correct_wallets)} wallets.")
