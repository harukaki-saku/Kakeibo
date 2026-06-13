"""Restore wallet master data from Entry table's walletId/walletName."""
import boto3
from datetime import datetime, timezone

dynamodb = boto3.resource("dynamodb", region_name="ap-northeast-1")
entries_table = dynamodb.Table("kakeibo-entries")
wallets_table = dynamodb.Table("kakeibo-wallets")

# Scan all entries to find unique walletId + walletName pairs
print("Scanning entries...")
response = entries_table.scan()
items = response.get("Items", [])
while "LastEvaluatedKey" in response:
    response = entries_table.scan(ExclusiveStartKey=response["LastEvaluatedKey"])
    items.extend(response.get("Items", []))

print(f"Found {len(items)} entries")

# Collect unique wallets per user
user_wallets = {}  # {userId: {walletId: walletName}}
for entry in items:
    uid = entry.get("userId")
    wid = entry.get("walletId")
    wname = entry.get("walletName")
    if uid and wid and wname:
        if uid not in user_wallets:
            user_wallets[uid] = {}
        user_wallets[uid][wid] = wname

    # Also check toWalletId (for transfers)
    twid = entry.get("toWalletId")
    twname = entry.get("toWalletName")
    if uid and twid and twname:
        user_wallets[uid][twid] = twname

# Get existing wallets to avoid duplicates
print("Checking existing wallets...")
existing_response = wallets_table.scan()
existing_items = existing_response.get("Items", [])
existing_keys = set()
for item in existing_items:
    existing_keys.add(f"{item['userId']}#{item['walletId']}")

# Insert missing wallets
now = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
created_count = 0

for uid, wallets in user_wallets.items():
    sort_order = len([k for k in existing_keys if k.startswith(f"{uid}#")])
    for wid, wname in wallets.items():
        key = f"{uid}#{wid}"
        if key in existing_keys:
            continue

        wallets_table.put_item(Item={
            "userId": uid,
            "walletId": wid,
            "name": wname,
            "initialBalance": 0,
            "icon": "wallet",
            "iconColor": "#64748b",
            "iconText": wname[:1] if wname else "?",
            "sortOrder": sort_order,
            "createdAt": now,
            "updatedAt": now,
        })
        sort_order += 1
        created_count += 1
        print(f"  Restored: {wname} (user: {uid[:8]}...)")

print(f"\nDone. Restored {created_count} wallets.")
