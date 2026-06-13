"""Entry CRUD Lambda handler (GET/POST/PUT/DELETE)."""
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

ENTRIES_TABLE = os.environ.get("ENTRIES_TABLE", "kakeibo-entries")
MONTHLY_BALANCES_TABLE = os.environ.get("MONTHLY_BALANCES_TABLE", "kakeibo-monthly-wallet-balances")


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
        if method == "GET" and path == "/entries":
            params = event.get("queryStringParameters", {}) or {}
            return _get_entries(user_id, params.get("yearMonth"))
        elif method == "POST" and path == "/entries":
            body = json.loads(event.get("body", "{}"))
            return _create_entry(user_id, body)
        elif method == "PUT" and "/entries/" in path:
            created_at = event.get("pathParameters", {}).get("createdAt", "")
            body = json.loads(event.get("body", "{}"))
            return _update_entry(user_id, created_at, body)
        elif method == "DELETE" and "/entries/" in path:
            created_at = event.get("pathParameters", {}).get("createdAt", "")
            return _delete_entry(user_id, created_at)
        elif method == "PUT" and path == "/profile/name":
            body = json.loads(event.get("body", "{}"))
            return _update_display_name(user_id, body)
        else:
            return _response(404, {"error": "NOT_FOUND", "message": "Route not found"})
    except DynamoDBError as e:
        return _response(500, {"error": "INTERNAL_ERROR", "message": str(e)})


# --- GET /entries ---

def _get_entries(user_id: str, year_month: str | None):
    """GET /entries?yearMonth=YYYY-MM"""
    if not year_month or len(year_month) != 7:
        return _response(400, {
            "error": "VALIDATION_ERROR",
            "message": "yearMonth parameter is required (YYYY-MM format)",
        })

    year_month_user_id = f"{user_id}#{year_month}"
    entries = query_by_partition_key(
        ENTRIES_TABLE,
        "yearMonthUserId",
        year_month_user_id,
        index_name="yearMonth-index",
    )

    # Sort: date descending, then createdAt descending
    entries.sort(key=lambda x: (x.get("date", ""), x.get("createdAt", "")), reverse=True)

    return _response(200, {"entries": entries})


# --- POST /entries ---

def _create_entry(user_id: str, body: dict):
    """POST /entries - Create entry (income/expense) or transfer pair."""
    errors = _validate_entry(body)
    if errors:
        return _response(400, {"error": "VALIDATION_ERROR", "message": "Validation failed", "details": errors})

    entry_type = body["entryType"]
    now = now_iso()
    date_str = body["date"]
    year_month = date_str[:7]  # YYYY-MM

    if entry_type == "transfer":
        return _create_transfer(user_id, body, now, date_str, year_month)
    else:
        return _create_single_entry(user_id, body, entry_type, now, date_str, year_month)


def _create_single_entry(user_id: str, body: dict, entry_type: str, now: str, date_str: str, year_month: str):
    """Create a single income or expense entry."""
    item = {
        "userId": user_id,
        "createdAt": now,
        "updatedAt": now,
        "date": date_str,
        "yearMonth": year_month,
        "yearMonthUserId": f"{user_id}#{year_month}",
        "entryType": entry_type,
        "categoryId": body.get("categoryId", ""),
        "categoryName": body.get("categoryName", ""),
        "itemName": body.get("itemName", ""),
        "amount": Decimal(str(body["amount"])),
        "walletId": body["walletId"],
        "walletName": body.get("walletName", ""),
        "memo": body.get("memo", ""),
    }

    if body.get("unitPrice") is not None:
        item["unitPrice"] = Decimal(str(body["unitPrice"]))
    if body.get("quantity") is not None:
        item["quantity"] = int(body["quantity"])

    put_item(ENTRIES_TABLE, item)
    _invalidate_monthly_balances(user_id, year_month)
    return _response(201, {"entry": item})


def _create_transfer(user_id: str, body: dict, now: str, date_str: str, year_month: str):
    """Create a transfer pair (transfer_out + transfer_in)."""
    transfer_id = str(uuid.uuid4())
    amount = Decimal(str(body["amount"]))

    base = {
        "userId": user_id,
        "updatedAt": now,
        "date": date_str,
        "yearMonth": year_month,
        "yearMonthUserId": f"{user_id}#{year_month}",
        "amount": amount,
        "walletId": body["walletId"],
        "walletName": body.get("walletName", ""),
        "toWalletId": body["toWalletId"],
        "toWalletName": body.get("toWalletName", ""),
        "transferId": transfer_id,
        "itemName": body.get("itemName", ""),
        "memo": body.get("memo", ""),
    }

    # transfer_out (from source wallet)
    out_entry = {**base, "createdAt": now, "entryType": "transfer_out"}

    # transfer_in (to destination wallet) - slightly later createdAt for uniqueness
    in_now = now[:-1] + "1Z"  # Add 1ms offset for unique SK
    in_entry = {
        **base,
        "createdAt": in_now,
        "entryType": "transfer_in",
        "walletId": body["toWalletId"],
        "walletName": body.get("toWalletName", ""),
        "toWalletId": body["walletId"],
        "toWalletName": body.get("walletName", ""),
    }

    # Use batch write (TransactWriteItems for atomicity)
    import boto3
    dynamodb = boto3.resource("dynamodb")
    table = dynamodb.Table(ENTRIES_TABLE)

    with table.batch_writer() as batch:
        batch.put_item(Item=out_entry)
        batch.put_item(Item=in_entry)

    _invalidate_monthly_balances(user_id, year_month)
    return _response(201, {"entries": [out_entry, in_entry]})


# --- PUT /entries/{createdAt} ---

def _update_entry(user_id: str, created_at: str, body: dict):
    """PUT /entries/{createdAt} - Update an existing entry."""
    existing = get_item(ENTRIES_TABLE, {"userId": user_id, "createdAt": created_at})
    if not existing:
        return _response(404, {"error": "NOT_FOUND", "message": "Entry not found"})
    if existing.get("userId") != user_id:
        return _response(403, {"error": "FORBIDDEN", "message": "Access denied"})

    errors = _validate_entry(body, is_update=True)
    if errors:
        return _response(400, {"error": "VALIDATION_ERROR", "message": "Validation failed", "details": errors})

    date_str = body.get("date", existing["date"])
    year_month = date_str[:7]
    old_year_month = existing.get("yearMonth", "")

    update_fields = {
        "updatedAt": now_iso(),
        "date": date_str,
        "yearMonth": year_month,
        "yearMonthUserId": f"{user_id}#{year_month}",
        "entryType": body.get("entryType", existing.get("entryType")),
        "amount": Decimal(str(body["amount"])) if "amount" in body else existing.get("amount"),
        "walletId": body.get("walletId", existing.get("walletId")),
        "walletName": body.get("walletName", existing.get("walletName")),
        "memo": body.get("memo", existing.get("memo", "")),
        "itemName": body.get("itemName", existing.get("itemName", "")),
    }

    entry_type = update_fields["entryType"]
    if entry_type in ("income", "expense"):
        update_fields["categoryId"] = body.get("categoryId", existing.get("categoryId", ""))
        update_fields["categoryName"] = body.get("categoryName", existing.get("categoryName", ""))

    if body.get("unitPrice") is not None:
        update_fields["unitPrice"] = Decimal(str(body["unitPrice"]))
    if body.get("quantity") is not None:
        update_fields["quantity"] = int(body["quantity"])

    result = update_item(ENTRIES_TABLE, {"userId": user_id, "createdAt": created_at}, update_fields)

    # Invalidate affected months
    _invalidate_monthly_balances(user_id, year_month)
    if old_year_month and old_year_month != year_month:
        _invalidate_monthly_balances(user_id, old_year_month)

    return _response(200, {"entry": result})


# --- DELETE /entries/{createdAt} ---

def _delete_entry(user_id: str, created_at: str):
    """DELETE /entries/{createdAt} - Delete an entry (or transfer pair)."""
    existing = get_item(ENTRIES_TABLE, {"userId": user_id, "createdAt": created_at})
    if not existing:
        return _response(404, {"error": "NOT_FOUND", "message": "Entry not found"})
    if existing.get("userId") != user_id:
        return _response(403, {"error": "FORBIDDEN", "message": "Access denied"})

    year_month = existing.get("yearMonth", "")
    entry_type = existing.get("entryType", "")

    # If transfer, delete both entries in the pair
    if entry_type in ("transfer_out", "transfer_in"):
        transfer_id = existing.get("transferId", "")
        if transfer_id:
            # Find the pair entry
            all_entries = query_by_partition_key(ENTRIES_TABLE, "userId", user_id)
            pair_entries = [e for e in all_entries if e.get("transferId") == transfer_id]
            for entry in pair_entries:
                delete_item(ENTRIES_TABLE, {"userId": user_id, "createdAt": entry["createdAt"]})
        else:
            delete_item(ENTRIES_TABLE, {"userId": user_id, "createdAt": created_at})
    else:
        delete_item(ENTRIES_TABLE, {"userId": user_id, "createdAt": created_at})

    _invalidate_monthly_balances(user_id, year_month)
    return _response(204, None)


# --- Validation ---

def _validate_entry(body: dict, is_update: bool = False) -> list[str]:
    """Validate entry input. Returns list of error messages."""
    errors = []

    if not is_update:
        if not body.get("date"):
            errors.append("date is required")
        if not body.get("entryType"):
            errors.append("entryType is required")

    entry_type = body.get("entryType", "")

    if entry_type and entry_type not in ("income", "expense", "transfer"):
        errors.append("entryType must be income, expense, or transfer")

    if "amount" in body:
        try:
            amount = float(body["amount"])
            if amount < 0.01 or amount > 999999999:
                errors.append("amount must be between 0.01 and 999,999,999")
        except (ValueError, TypeError):
            errors.append("amount must be a number")

    if not is_update and not body.get("amount"):
        errors.append("amount is required")

    if not is_update and not body.get("walletId"):
        errors.append("walletId is required")

    if entry_type in ("income", "expense"):
        if not is_update and not body.get("categoryId"):
            errors.append("categoryId is required for income/expense")

    if entry_type == "transfer":
        if not body.get("toWalletId"):
            errors.append("toWalletId is required for transfer")
        if body.get("walletId") and body.get("toWalletId") and body["walletId"] == body["toWalletId"]:
            errors.append("walletId and toWalletId must be different")

    # Validate unitPrice/quantity
    if body.get("unitPrice") is not None:
        try:
            up = float(body["unitPrice"])
            if up < 0.01 or up > 999999999:
                errors.append("unitPrice must be between 0.01 and 999,999,999")
        except (ValueError, TypeError):
            errors.append("unitPrice must be a number")
        if body.get("quantity") is None:
            errors.append("quantity is required when unitPrice is provided")

    if body.get("quantity") is not None:
        try:
            qty = int(body["quantity"])
            if qty < 1 or qty > 9999:
                errors.append("quantity must be between 1 and 9,999")
        except (ValueError, TypeError):
            errors.append("quantity must be an integer")
        if body.get("unitPrice") is None:
            errors.append("unitPrice is required when quantity is provided")

    return errors


# --- Helper ---

def _invalidate_monthly_balances(user_id: str, year_month: str):
    """Delete MonthlyWalletBalance for the given month and all subsequent months (cache invalidation)."""
    all_balances = query_by_partition_key(MONTHLY_BALANCES_TABLE, "userId", user_id)

    # Delete entries for this month and later
    keys_to_delete = []
    for item in all_balances:
        item_ym = item.get("yearMonth", "")
        if item_ym >= year_month:
            keys_to_delete.append({
                "userId": user_id,
                "yearMonth#walletId": item["yearMonth#walletId"],
            })

    if keys_to_delete:
        batch_delete_items(MONTHLY_BALANCES_TABLE, keys_to_delete)


def _response(status_code: int, body: dict | None):
    """Build HTTP response."""
    resp = {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
    }
    if body is not None:
        resp["body"] = json.dumps(body, default=str)
    return resp


def _update_display_name(user_id: str, body: dict):
    """PUT /profile/name - Update user display name via admin API."""
    import boto3

    name = body.get("name", "").strip()
    if not name or len(name) > 50:
        return _response(400, {
            "error": "VALIDATION_ERROR",
            "message": "name is required and must be 1-50 characters",
        })

    cognito_client = boto3.client("cognito-idp")
    user_pool_id = os.environ["COGNITO_USER_POOL_ID"]

    # Find the Cognito username for this sub (userId)
    try:
        # List users with sub filter
        response = cognito_client.list_users(
            UserPoolId=user_pool_id,
            Filter=f'sub = "{user_id}"',
            Limit=1,
        )
        users = response.get("Users", [])
        if not users:
            return _response(404, {"error": "NOT_FOUND", "message": "User not found"})

        cognito_username = users[0]["Username"]

        # Update the name attribute
        cognito_client.admin_update_user_attributes(
            UserPoolId=user_pool_id,
            Username=cognito_username,
            UserAttributes=[{"Name": "name", "Value": name}],
        )

        return _response(200, {"name": name})
    except Exception as e:
        print(f"[ERROR] Failed to update display name: {e}")
        return _response(500, {"error": "INTERNAL_ERROR", "message": "Failed to update display name"})
