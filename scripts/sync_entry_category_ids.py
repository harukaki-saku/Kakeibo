"""Sync entry categoryId values to match current category master (by name + type)."""
from datetime import datetime, timezone

import boto3

dynamodb = boto3.resource("dynamodb", region_name="ap-northeast-1")
entries_table = dynamodb.Table("kakeibo-entries")
categories_table = dynamodb.Table("kakeibo-categories")


def load_all_items(table):
    items = []
    response = table.scan()
    items.extend(response.get("Items", []))
    while "LastEvaluatedKey" in response:
        response = table.scan(ExclusiveStartKey=response["LastEvaluatedKey"])
        items.extend(response.get("Items", []))
    return items


def entry_category_type(entry_type: str) -> str | None:
    if entry_type in ("income", "expense"):
        return entry_type
    return None


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def build_category_maps(categories: list) -> tuple[dict, dict]:
    """Return (by_id, by_name_type) lookups for a user's categories."""
    by_id = {c["categoryId"]: c for c in categories}
    by_name_type = {}
    for cat in categories:
        name = (cat.get("name") or "").strip()
        cat_type = cat.get("categoryType") or "expense"
        if name:
            by_name_type[(name, cat_type)] = cat
    return by_id, by_name_type


def sync_user_entries(user_id: str, categories: list, entries: list) -> int:
    by_id, by_name_type = build_category_maps(categories)
    updated = 0
    now = now_iso()

    for entry in entries:
        entry_type = entry.get("entryType", "")
        cat_type = entry_category_type(entry_type)
        if not cat_type:
            continue

        category_name = (entry.get("categoryName") or "").strip()
        category_id = entry.get("categoryId", "")
        if not category_name:
            continue

        master = by_name_type.get((category_name, cat_type))
        if not master:
            print(f"  SKIP no master: {category_name} ({cat_type}) entry {entry.get('createdAt', '')[:10]}")
            continue

        master_id = master["categoryId"]
        master_name = master["name"]
        if category_id == master_id and category_name == master_name:
            continue

        entries_table.update_item(
            Key={"userId": user_id, "createdAt": entry["createdAt"]},
            UpdateExpression="SET categoryId = :cid, categoryName = :cname, updatedAt = :now",
            ExpressionAttributeValues={
                ":cid": master_id,
                ":cname": master_name,
                ":now": now,
            },
        )
        print(
            f"  FIXED {entry.get('date')} {category_name}: "
            f"{(category_id or 'none')[:8]} -> {master_id[:8]}"
        )
        updated += 1

    return updated


def main():
    all_categories = load_all_items(categories_table)
    all_entries = load_all_items(entries_table)

    categories_by_user: dict[str, list] = {}
    for cat in all_categories:
        categories_by_user.setdefault(cat["userId"], []).append(cat)

    entries_by_user: dict[str, list] = {}
    for entry in all_entries:
        entries_by_user.setdefault(entry["userId"], []).append(entry)

    total = 0
    for user_id, entries in entries_by_user.items():
        categories = categories_by_user.get(user_id, [])
        if not categories:
            continue
        print(f"\nUser {user_id[:8]}... ({len(entries)} entries, {len(categories)} categories)")
        total += sync_user_entries(user_id, categories, entries)

    print(f"\nDone. Updated {total} entries.")


if __name__ == "__main__":
    main()
