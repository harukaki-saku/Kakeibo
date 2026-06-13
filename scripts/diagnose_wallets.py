"""Diagnose wallet master vs entry data for a user."""
import sys
from collections import defaultdict
from pathlib import Path

import boto3

sys.path.insert(0, str(Path(__file__).resolve().parent))
from env_local import load_env_local

USER_ID = sys.argv[1] if len(sys.argv) > 1 else load_env_local().get("USER_ID")
if not USER_ID:
    raise SystemExit("Usage: python diagnose_wallets.py [user_id]  (or set USER_ID in .env.local)")
REGION = "ap-northeast-1"


def main():
    ddb = boto3.resource("dynamodb", region_name=REGION)
    key = boto3.dynamodb.conditions.Key

    wallets = ddb.Table("kakeibo-wallets").query(
        KeyConditionExpression=key("userId").eq(USER_ID)
    )["Items"]
    print(f"=== Wallets master ({len(wallets)}) user={USER_ID[:8]}... ===")
    master_ids = set()
    for w in sorted(wallets, key=lambda x: x.get("sortOrder", 0)):
        wid = w.get("walletId", "")
        master_ids.add(wid)
        name = w.get("name", "?")
        ib = w.get("initialBalance", 0)
        print(f"  {name:20s} | id: {wid} | initialBalance: {ib}")

    entries = ddb.Table("kakeibo-entries").query(
        KeyConditionExpression=key("userId").eq(USER_ID)
    )["Items"]
    print(f"\n=== Entries: {len(entries)} total ===")

    by_wallet = defaultdict(lambda: {"count": 0, "name": "", "months": set()})
    for e in entries:
        wid = e.get("walletId", "")
        by_wallet[wid]["count"] += 1
        by_wallet[wid]["name"] = e.get("walletName", "?")
        ym = e.get("yearMonth") or (e.get("date") or "")[:7]
        if ym:
            by_wallet[wid]["months"].add(ym)

    print("\n=== Entry walletId vs master ===")
    for wid, d in sorted(by_wallet.items(), key=lambda x: -x[1]["count"]):
        status = "OK" if wid in master_ids else "MISMATCH"
        months = ", ".join(sorted(d["months"]))
        print(
            f"  {d['name']:20s} | {wid} | entries: {d['count']:2d} | "
            f"months: {months} | {status}"
        )

    orphans = [wid for wid in by_wallet if wid not in master_ids]
    if orphans:
        print("\n*** Orphan walletIds (in entries, NOT in master) ***")
        for wid in orphans:
            print(f"    {by_wallet[wid]['name']} -> {wid}")

    missing = master_ids - set(by_wallet.keys())
    if missing:
        print("\n*** Master wallets with NO entries ***")
        for w in wallets:
            if w["walletId"] in missing:
                print(f"    {w.get('name')} -> {w['walletId']}")

    monthly = ddb.Table("kakeibo-monthly-wallet-balances").query(
        KeyConditionExpression=key("userId").eq(USER_ID)
    )["Items"]
    print(f"\n=== Monthly balance cache ({len(monthly)} records) ===")
    for m in sorted(monthly, key=lambda x: (x.get("yearMonth", ""), x.get("walletId", ""))):
        wid = m.get("walletId", "?")
        name = next((w.get("name") for w in wallets if w.get("walletId") == wid), "?")
        print(
            f"  {m.get('yearMonth')} | {name:12s} | {wid[:8]}... | "
            f"opening: {m.get('openingBalance', 0)}"
        )


if __name__ == "__main__":
    main()
