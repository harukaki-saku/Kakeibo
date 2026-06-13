"""Check entries for current user's wallet data."""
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
    raise SystemExit("Usage: python check_entries.py [user_id]  (or set USER_ID in .env.local)")

response = table.query(
    KeyConditionExpression=boto3.dynamodb.conditions.Key("userId").eq(user_id)
)
items = response.get("Items", [])

print(f"User {user_id[:8]}... has {len(items)} entries\n")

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

print("Wallets used in entries:")
for wid, data in wallets.items():
    print(f"  {data['name']:20s} | id: {wid} | count: {data['count']}")
