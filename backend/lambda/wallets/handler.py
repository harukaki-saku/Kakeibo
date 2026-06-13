"""Wallet CRUD + Balance Lambda handler."""
import json
import os
import uuid
from decimal import Decimal

from shared.auth import verify_token, TokenVerificationError
from shared.db import (
    query_by_partition_key,
    put_item,
    update_item,
    delete_item,
    get_item,
    batch_delete_items,
    now_iso,
    DynamoDBError,
)

WALLETS_TABLE = os.environ.get("WALLETS_TABLE", "kakeibo-wallets")
ENTRIES_TABLE = os.environ.get("ENTRIES_TABLE", "kakeibo-entries")
MONTHLY_BALANCES_TABLE = os.environ.get("MONTHLY_BALANCES_TABLE", "kakeibo-monthly-wallet-balances")
WALLET_BUDGETS_TABLE = os.environ.get("WALLET_BUDGETS_TABLE", "kakeibo-wallet-budgets")


def _to_decimal(value) -> Decimal:
    """Convert DynamoDB Number/Decimal/str/int to Decimal safely."""
    if value is None:
        return Decimal(0)
    return Decimal(str(value))


def _wallet_initial_balance(wallet: dict) -> Decimal:
    return _to_decimal(wallet.get("initialBalance"))


def _entry_year_month(entry: dict) -> str:
    ym = entry.get("yearMonth")
    if ym:
        return ym
    date = entry.get("date") or ""
    return date[:7] if len(date) >= 7 else ""


def _entry_before_month(entry: dict, year_month: str) -> bool:
    ym = _entry_year_month(entry)
    if ym:
        return ym < year_month
    date = entry.get("date") or ""
    return date < f"{year_month}-01"


def _unique_wallet_ids_by_name(wallets: list) -> dict[str, str]:
    """Return walletName -> walletId only when the name is unique for this user."""
    name_counts: dict[str, int] = {}
    name_to_id: dict[str, str] = {}
    for w in wallets:
        name = (w.get("name") or "").strip()
        if not name:
            continue
        name_counts[name] = name_counts.get(name, 0) + 1
        name_to_id[name] = w["walletId"]
    return {name: wid for name, wid in name_to_id.items() if name_counts[name] == 1}


def _resolve_stale_wallet_id(
    wallet_id: str | None,
    wallet_name: str | None,
    known_ids: set[str],
    unique_names: dict[str, str],
) -> str | None:
    """Remap a stale walletId by name only when the name matches exactly one wallet."""
    if not wallet_id or wallet_id in known_ids:
        return wallet_id
    wname = (wallet_name or "").strip()
    if wname in unique_names:
        return unique_names[wname]
    return wallet_id


def _remap_entry_wallet_ids(entries: list, wallets: list) -> list:
    """Map entries with stale walletIds to current wallets when the name is unambiguous."""
    known_ids = {w["walletId"] for w in wallets}
    unique_names = _unique_wallet_ids_by_name(wallets)

    remapped = []
    for entry in entries:
        entry = dict(entry)
        entry["walletId"] = _resolve_stale_wallet_id(
            entry.get("walletId"), entry.get("walletName"), known_ids, unique_names
        )

        resolved_to = _resolve_stale_wallet_id(
            entry.get("toWalletId"), entry.get("toWalletName"), known_ids, unique_names
        )
        if resolved_to:
            entry["toWalletId"] = resolved_to
            if entry.get("entryType") == "transfer_in":
                entry["walletId"] = _resolve_stale_wallet_id(
                    entry.get("walletId"), entry.get("toWalletName"), known_ids, unique_names
                )

        remapped.append(entry)
    return remapped


def lambda_handler(event, context):
    """Route requests to appropriate handler."""
    try:
        auth_header = event.get("headers", {}).get("authorization", "")
        user_id = verify_token(auth_header)
    except TokenVerificationError:
        return _response(401, {"error": "UNAUTHORIZED", "message": "Invalid or expired token"})

    method = event.get("requestContext", {}).get("http", {}).get("method", "")
    path = event.get("rawPath", "")

    try:
        if method == "GET" and path == "/wallets/balances":
            params = event.get("queryStringParameters", {}) or {}
            year_month = params.get("yearMonth")
            return _get_balances(user_id, year_month)
        elif method == "GET" and path == "/wallets":
            return _get_wallets(user_id)
        elif method == "POST" and path == "/wallets":
            body = json.loads(event.get("body", "{}"))
            return _create_wallet(user_id, body)
        elif method == "PUT" and "/wallets/" in path:
            wallet_id = event.get("pathParameters", {}).get("walletId", "")
            body = json.loads(event.get("body", "{}"))
            return _update_wallet(user_id, wallet_id, body)
        elif method == "DELETE" and "/wallets/" in path:
            wallet_id = event.get("pathParameters", {}).get("walletId", "")
            return _delete_wallet(user_id, wallet_id)
        else:
            return _response(404, {"error": "NOT_FOUND", "message": "Route not found"})
    except DynamoDBError as e:
        return _response(500, {"error": "INTERNAL_ERROR", "message": str(e)})


def _get_wallets(user_id: str):
    """GET /wallets - List all wallets for the user."""
    items = query_by_partition_key(WALLETS_TABLE, "userId", user_id)

    # If no wallets exist, create defaults for first-time user
    if not items:
        items = _create_default_wallets(user_id)

    items.sort(key=lambda x: x.get("sortOrder", 0))
    return _response(200, {"wallets": items})


def _sanitize_wallets(user_id: str, wallets: list) -> list:
    """Remove orphan wallets without names and heal names from entry data."""
    name_map = _wallet_names_from_entries(user_id)
    cleaned = []

    for wallet in wallets:
        wid = wallet.get("walletId", "")
        name = (wallet.get("name") or "").strip()

        if not name:
            healed = name_map.get(wid, "")
            if healed:
                wallet = update_item(
                    WALLETS_TABLE,
                    {"userId": user_id, "walletId": wid},
                    {"name": healed, "updatedAt": now_iso()},
                )
                cleaned.append(wallet)
            elif wid not in name_map:
                # No entries reference this wallet — remove junk records (e.g. name=null)
                delete_item(WALLETS_TABLE, {"userId": user_id, "walletId": wid})
            else:
                cleaned.append(wallet)
        else:
            cleaned.append(wallet)

    return cleaned


def _wallet_names_from_entries(user_id: str) -> dict[str, str]:
    """Build walletId -> latest walletName mapping from all user entries."""
    entries = query_by_partition_key(ENTRIES_TABLE, "userId", user_id)
    name_map: dict[str, str] = {}

    for entry in entries:
        created = entry.get("createdAt", "")
        wid = entry.get("walletId")
        wname = (entry.get("walletName") or "").strip()
        if wid and wname and created >= name_map.get(f"{wid}__ts", ""):
            name_map[wid] = wname
            name_map[f"{wid}__ts"] = created

        twid = entry.get("toWalletId")
        twname = (entry.get("toWalletName") or "").strip()
        if twid and twname and created >= name_map.get(f"{twid}__ts", ""):
            name_map[twid] = twname
            name_map[f"{twid}__ts"] = created

    return {k: v for k, v in name_map.items() if not k.endswith("__ts")}


def _create_default_wallets(user_id: str) -> list:
    """Create default wallets for a new user."""
    defaults = [("現金", "wallet", "#64748b", "現")]
    now = now_iso()
    items = []
    for i, (name, icon, icon_color, icon_text) in enumerate(defaults):
        item = {
            "userId": user_id,
            "walletId": str(uuid.uuid4()),
            "name": name,
            "initialBalance": 0,
            "icon": icon,
            "iconColor": icon_color,
            "iconText": icon_text,
            "sortOrder": i,
            "createdAt": now,
            "updatedAt": now,
        }
        put_item(WALLETS_TABLE, item)
        items.append(item)
    return items


def _create_wallet(user_id: str, body: dict):
    """POST /wallets - Create a new wallet."""
    name = body.get("name", "").strip()
    if not name or len(name) > 100:
        return _response(400, {
            "error": "VALIDATION_ERROR",
            "message": "name is required and must be 1-100 characters",
        })

    initial_balance = body.get("initialBalance", 0)
    try:
        initial_balance = int(_to_decimal(initial_balance))
    except (ValueError, TypeError, ArithmeticError):
        return _response(400, {
            "error": "VALIDATION_ERROR",
            "message": "initialBalance must be an integer",
        })

    # Get current max sortOrder
    existing = query_by_partition_key(WALLETS_TABLE, "userId", user_id)
    max_sort = max((item.get("sortOrder", 0) for item in existing), default=-1)

    now = now_iso()
    item = {
        "userId": user_id,
        "walletId": str(uuid.uuid4()),
        "name": name,
        "initialBalance": initial_balance,
        "icon": body.get("icon", "wallet"),
        "iconColor": body.get("iconColor", "#64748b"),
        "iconText": body.get("iconText", name[:1] if name else "?")[:2],
        "sortOrder": max_sort + 1,
        "createdAt": now,
        "updatedAt": now,
    }
    put_item(WALLETS_TABLE, item)
    return _response(201, {"wallet": item})


def _update_wallet(user_id: str, wallet_id: str, body: dict):
    """PUT /wallets/{walletId} - Update a wallet."""
    existing = get_item(WALLETS_TABLE, {"userId": user_id, "walletId": wallet_id})
    if not existing:
        return _response(404, {"error": "NOT_FOUND", "message": "Wallet not found"})
    if existing.get("userId") != user_id:
        return _response(403, {"error": "FORBIDDEN", "message": "Access denied"})

    name = body.get("name", "").strip()
    if not name or len(name) > 100:
        return _response(400, {
            "error": "VALIDATION_ERROR",
            "message": "name is required and must be 1-100 characters",
        })

    update_fields = {"name": name, "updatedAt": now_iso()}

    if "initialBalance" in body:
        try:
            new_balance = int(_to_decimal(body["initialBalance"]))
            update_fields["initialBalance"] = new_balance
        except (ValueError, TypeError, ArithmeticError):
            return _response(400, {
                "error": "VALIDATION_ERROR",
                "message": "initialBalance must be an integer",
            })

    if "icon" in body:
        update_fields["icon"] = body["icon"]

    if "iconColor" in body:
        update_fields["iconColor"] = body["iconColor"]

    if "iconText" in body:
        update_fields["iconText"] = body["iconText"][:2]

    if "sortOrder" in body:
        update_fields["sortOrder"] = int(body["sortOrder"])

    result = update_item(
        WALLETS_TABLE,
        {"userId": user_id, "walletId": wallet_id},
        update_fields,
    )

    if "initialBalance" in update_fields:
        old_balance = int(_to_decimal(existing.get("initialBalance")))
        if update_fields["initialBalance"] != old_balance:
            _invalidate_all_monthly_balances(user_id)

    return _response(200, {"wallet": result})


def _delete_wallet(user_id: str, wallet_id: str):
    """DELETE /wallets/{walletId} - Delete a wallet."""
    existing = get_item(WALLETS_TABLE, {"userId": user_id, "walletId": wallet_id})
    if not existing:
        return _response(404, {"error": "NOT_FOUND", "message": "Wallet not found"})
    if existing.get("userId") != user_id:
        return _response(403, {"error": "FORBIDDEN", "message": "Access denied"})

    delete_item(WALLETS_TABLE, {"userId": user_id, "walletId": wallet_id})
    return _response(204, None)


def _get_balances(user_id: str, year_month: str | None):
    """GET /wallets/balances - Get wallet balances with opening balance."""
    from datetime import datetime

    if not year_month:
        year_month = datetime.now().strftime("%Y-%m")

    # Get all wallets (drop invalid records without names)
    wallets = query_by_partition_key(WALLETS_TABLE, "userId", user_id)
    wallets = [w for w in wallets if (w.get("name") or "").strip()]
    wallets.sort(key=lambda x: x.get("sortOrder", 0))

    # All entries for opening-balance calculation (single query)
    raw_entries = query_by_partition_key(ENTRIES_TABLE, "userId", user_id)
    all_entries = _remap_entry_wallet_ids(raw_entries, wallets)
    prior_entries = [e for e in all_entries if _entry_before_month(e, year_month)]
    month_entries = [e for e in all_entries if _entry_year_month(e) == year_month]

    # Get MonthlyWalletBalance for the month
    monthly_balances = query_by_partition_key(
        MONTHLY_BALANCES_TABLE, "userId", user_id,
        sk_name="yearMonth#walletId", sk_begins_with=f"{year_month}#",
    )
    balance_map = {item["walletId"]: item["openingBalance"] for item in monthly_balances}

    # Always recalculate opening balance (fixes stale cached zeros)
    for wallet in wallets:
        wid = wallet["walletId"]
        initial = _wallet_initial_balance(wallet)
        opening = _calculate_opening_balance(wid, prior_entries, initial)
        opening_int = int(opening)
        cached = balance_map.get(wid)
        balance_map[wid] = opening

        if cached is None or int(_to_decimal(cached)) != opening_int:
            put_item(MONTHLY_BALANCES_TABLE, {
                "userId": user_id,
                "yearMonth#walletId": f"{year_month}#{wid}",
                "yearMonth": year_month,
                "walletId": wid,
                "openingBalance": opening_int,
                "createdAt": now_iso(),
            })

    # Get wallet budgets for the month
    wallet_budgets = query_by_partition_key(
        WALLET_BUDGETS_TABLE, "userId", user_id,
        sk_name="yearMonth#walletId", sk_begins_with=f"{year_month}#",
    )
    budget_map = {item["walletId"]: item.get("budgetAmount", 0) for item in wallet_budgets}

    # Calculate current balance per wallet
    balances = []
    total_balance = Decimal(0)

    for wallet in wallets:
        wid = wallet["walletId"]
        opening = Decimal(str(balance_map.get(wid, 0)))
        current = opening + _sum_wallet_changes(month_entries, wid)
        total_balance += current

        balances.append({
            "walletId": wid,
            "walletName": wallet.get("name", ""),
            "initialBalance": float(_wallet_initial_balance(wallet)),
            "openingBalance": float(opening),
            "currentBalance": float(current),
            "budgetAmount": budget_map.get(wid),
        })

    return _response(200, {
        "yearMonth": year_month,
        "balances": balances,
        "totalBalance": float(total_balance),
    })


def _sum_wallet_changes(entries: list, wallet_id: str) -> Decimal:
    """Sum income/expense/transfer changes for a wallet from entry list."""
    income_sum = Decimal(0)
    expense_sum = Decimal(0)
    transfer_in_sum = Decimal(0)
    transfer_out_sum = Decimal(0)

    for entry in entries:
        if entry.get("walletId") != wallet_id:
            continue
        amount = Decimal(str(entry.get("amount", 0)))
        entry_type = entry.get("entryType", "")
        if entry_type == "income":
            income_sum += amount
        elif entry_type == "expense":
            expense_sum += amount
        elif entry_type == "transfer_out":
            transfer_out_sum += amount
        elif entry_type == "transfer_in":
            transfer_in_sum += amount

    return income_sum - expense_sum + transfer_in_sum - transfer_out_sum


def _calculate_opening_balance(
    wallet_id: str,
    prior_entries: list,
    initial_balance: Decimal,
) -> Decimal:
    """Calculate opening balance from initialBalance plus all entries before the target month."""
    return _to_decimal(initial_balance) + _sum_wallet_changes(prior_entries, wallet_id)


def _invalidate_all_monthly_balances(user_id: str) -> None:
    """Delete all MonthlyWalletBalance cache records for a user."""
    all_balances = query_by_partition_key(MONTHLY_BALANCES_TABLE, "userId", user_id)
    if not all_balances:
        return
    keys = [
        {"userId": user_id, "yearMonth#walletId": item["yearMonth#walletId"]}
        for item in all_balances
    ]
    batch_delete_items(MONTHLY_BALANCES_TABLE, keys)


def _response(status_code: int, body: dict | None):
    """Build HTTP response."""
    resp = {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
    }
    if body is not None:
        resp["body"] = json.dumps(body, default=str)
    return resp
