"""Set initialBalance from current MonthlyWalletBalance opening values, then clear cache."""
import sys
from pathlib import Path

import boto3

sys.path.insert(0, str(Path(__file__).resolve().parent))
from env_local import load_env_local

dynamodb = boto3.resource("dynamodb", region_name="ap-northeast-1")
wallets_table = dynamodb.Table("kakeibo-wallets")
monthly_table = dynamodb.Table("kakeibo-monthly-wallet-balances")

user_id = sys.argv[1] if len(sys.argv) > 1 else load_env_local().get("USER_ID")
if not user_id:
    raise SystemExit("Usage: python fix_initial_balance.py [user_id]  (or set USER_ID in .env.local)")

# Get current monthly balances for this user (most recent month)
response = monthly_table.scan()
all_monthly = [i for i in response.get("Items", []) if i.get("userId") == user_id]

# Find the earliest month's opening balance per wallet (that's the true initial state)
# Or use current month's opening balance as requested
wallet_opening = {}  # walletId -> openingBalance
for item in all_monthly:
    wid = item.get("walletId")
    ym = item.get("yearMonth", "")
    opening = item.get("openingBalance", 0)
    # Keep the earliest month's value as initial balance
    if wid not in wallet_opening or ym < wallet_opening[wid]["yearMonth"]:
        wallet_opening[wid] = {"openingBalance": opening, "yearMonth": ym}

print("Setting initialBalance from earliest monthly opening:")
for wid, data in wallet_opening.items():
    opening = int(data["openingBalance"])
    print(f"  walletId {wid[:8]}... -> initialBalance = {opening} (from {data['yearMonth']})")

    # Update wallet's initialBalance
    wallets_table.update_item(
        Key={"userId": user_id, "walletId": wid},
        UpdateExpression="SET initialBalance = :val",
        ExpressionAttributeValues={":val": opening},
    )

# Clear all monthly balance cache
print(f"\nClearing {len(all_monthly)} monthly balance cache records...")
with monthly_table.batch_writer() as batch:
    for item in all_monthly:
        batch.delete_item(Key={
            "userId": item["userId"],
            "yearMonth#walletId": item["yearMonth#walletId"],
        })

print("Done. Next access will recalculate from initialBalance.")
