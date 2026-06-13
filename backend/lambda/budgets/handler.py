"""Budget CRUD + Actuals Lambda handler."""
import json
import os
from decimal import Decimal

from shared.auth import verify_token, TokenVerificationError
from shared.db import (
    query_by_partition_key,
    put_item,
    now_iso,
    DynamoDBError,
)

CATEGORY_BUDGETS_TABLE = os.environ.get("CATEGORY_BUDGETS_TABLE", "kakeibo-category-budgets")
WALLET_BUDGETS_TABLE = os.environ.get("WALLET_BUDGETS_TABLE", "kakeibo-wallet-budgets")
ENTRIES_TABLE = os.environ.get("ENTRIES_TABLE", "kakeibo-entries")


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
        if method == "GET" and path == "/budgets":
            params = event.get("queryStringParameters", {}) or {}
            return _get_budgets(user_id, params.get("yearMonth"))
        elif method == "PUT" and path == "/budgets":
            body = json.loads(event.get("body", "{}"))
            return _save_budgets(user_id, body)
        elif method == "GET" and path == "/budgets/actuals":
            params = event.get("queryStringParameters", {}) or {}
            return _get_actuals(user_id, params.get("yearMonth"))
        else:
            return _response(404, {"error": "NOT_FOUND", "message": "Route not found"})
    except DynamoDBError as e:
        return _response(500, {"error": "INTERNAL_ERROR", "message": str(e)})


# --- GET /budgets ---

def _get_budgets(user_id: str, year_month: str | None):
    """GET /budgets?yearMonth=YYYY-MM - Get budgets (auto-apply previous month if empty)."""
    if not year_month or len(year_month) != 7:
        return _response(400, {
            "error": "VALIDATION_ERROR",
            "message": "yearMonth parameter is required (YYYY-MM format)",
        })

    # Get current month budgets
    cat_budgets = query_by_partition_key(
        CATEGORY_BUDGETS_TABLE, "userId", user_id,
        sk_name="yearMonth#categoryId", sk_begins_with=f"{year_month}#",
    )
    wallet_budgets = query_by_partition_key(
        WALLET_BUDGETS_TABLE, "userId", user_id,
        sk_name="yearMonth#walletId", sk_begins_with=f"{year_month}#",
    )

    # If no budgets exist, auto-apply previous month
    if not cat_budgets and not wallet_budgets:
        prev_year_month = _get_previous_month(year_month)
        cat_budgets = query_by_partition_key(
            CATEGORY_BUDGETS_TABLE, "userId", user_id,
            sk_name="yearMonth#categoryId", sk_begins_with=f"{prev_year_month}#",
        )
        wallet_budgets = query_by_partition_key(
            WALLET_BUDGETS_TABLE, "userId", user_id,
            sk_name="yearMonth#walletId", sk_begins_with=f"{prev_year_month}#",
        )
        # Mark as from previous month (don't save yet - let user confirm)

    return _response(200, {
        "yearMonth": year_month,
        "categoryBudgets": [
            {
                "categoryId": b.get("categoryId", ""),
                "categoryName": b.get("categoryName", ""),
                "budgetAmount": b.get("budgetAmount", 0),
            }
            for b in cat_budgets
        ],
        "walletBudgets": [
            {
                "walletId": b.get("walletId", ""),
                "walletName": b.get("walletName", ""),
                "budgetAmount": b.get("budgetAmount", 0),
            }
            for b in wallet_budgets
        ],
    })


# --- PUT /budgets ---

def _save_budgets(user_id: str, body: dict):
    """PUT /budgets - Save category and wallet budgets."""
    year_month = body.get("yearMonth")
    if not year_month or len(year_month) != 7:
        return _response(400, {
            "error": "VALIDATION_ERROR",
            "message": "yearMonth is required (YYYY-MM format)",
        })

    cat_budgets = body.get("categoryBudgets", [])
    wallet_budgets = body.get("walletBudgets", [])

    # Validate budget amounts
    for budget in cat_budgets + wallet_budgets:
        amount = budget.get("budgetAmount", 0)
        try:
            amount = int(amount)
            if amount < 0 or amount > 999999999:
                return _response(400, {
                    "error": "VALIDATION_ERROR",
                    "message": "budgetAmount must be between 0 and 999,999,999",
                })
        except (ValueError, TypeError):
            return _response(400, {
                "error": "VALIDATION_ERROR",
                "message": "budgetAmount must be an integer",
            })

    now = now_iso()
    saved_count = 0

    # Save category budgets
    for budget in cat_budgets:
        category_id = budget.get("categoryId", "")
        if not category_id:
            continue
        put_item(CATEGORY_BUDGETS_TABLE, {
            "userId": user_id,
            "yearMonth#categoryId": f"{year_month}#{category_id}",
            "yearMonth": year_month,
            "categoryId": category_id,
            "categoryName": budget.get("categoryName", ""),
            "budgetAmount": int(budget.get("budgetAmount", 0)),
            "createdAt": now,
            "updatedAt": now,
        })
        saved_count += 1

    # Save wallet budgets
    for budget in wallet_budgets:
        wallet_id = budget.get("walletId", "")
        if not wallet_id:
            continue
        put_item(WALLET_BUDGETS_TABLE, {
            "userId": user_id,
            "yearMonth#walletId": f"{year_month}#{wallet_id}",
            "yearMonth": year_month,
            "walletId": wallet_id,
            "walletName": budget.get("walletName", ""),
            "budgetAmount": int(budget.get("budgetAmount", 0)),
            "createdAt": now,
            "updatedAt": now,
        })
        saved_count += 1

    return _response(200, {"yearMonth": year_month, "savedCount": saved_count})


# --- GET /budgets/actuals ---

def _get_actuals(user_id: str, year_month: str | None):
    """GET /budgets/actuals?yearMonth=YYYY-MM - Get budget vs actual comparison."""
    if not year_month or len(year_month) != 7:
        return _response(400, {
            "error": "VALIDATION_ERROR",
            "message": "yearMonth parameter is required (YYYY-MM format)",
        })

    # Get entries for the month
    year_month_user_id = f"{user_id}#{year_month}"
    entries = query_by_partition_key(
        ENTRIES_TABLE, "yearMonthUserId", year_month_user_id,
        index_name="yearMonth-index",
    )

    # Aggregate by category (expense) and wallet (expense)
    category_actuals: dict[str, dict] = {}  # categoryId -> {name, amount}
    category_income: dict[str, dict] = {}  # categoryId -> {name, amount}
    wallet_actuals: dict[str, dict] = {}  # walletId -> {name, amount}
    total_income = Decimal(0)
    total_expense = Decimal(0)

    for entry in entries:
        entry_type = entry.get("entryType", "")
        amount = Decimal(str(entry.get("amount", 0)))

        if entry_type == "income":
            total_income += amount
            cat_id = entry.get("categoryId", "")
            if cat_id:
                if cat_id not in category_income:
                    category_income[cat_id] = {"categoryName": entry.get("categoryName", ""), "amount": Decimal(0)}
                category_income[cat_id]["amount"] += amount

        elif entry_type == "expense":
            total_expense += amount
            cat_id = entry.get("categoryId", "")
            wallet_id = entry.get("walletId", "")

            if cat_id:
                if cat_id not in category_actuals:
                    category_actuals[cat_id] = {"categoryName": entry.get("categoryName", ""), "amount": Decimal(0)}
                category_actuals[cat_id]["amount"] += amount

            if wallet_id:
                if wallet_id not in wallet_actuals:
                    wallet_actuals[wallet_id] = {"walletName": entry.get("walletName", ""), "amount": Decimal(0)}
                wallet_actuals[wallet_id]["amount"] += amount

    # Get budgets
    cat_budgets = query_by_partition_key(
        CATEGORY_BUDGETS_TABLE, "userId", user_id,
        sk_name="yearMonth#categoryId", sk_begins_with=f"{year_month}#",
    )
    wallet_budgets = query_by_partition_key(
        WALLET_BUDGETS_TABLE, "userId", user_id,
        sk_name="yearMonth#walletId", sk_begins_with=f"{year_month}#",
    )

    cat_budget_map = {b["categoryId"]: b.get("budgetAmount", 0) for b in cat_budgets}
    wallet_budget_map = {b["walletId"]: b.get("budgetAmount", 0) for b in wallet_budgets}

    # Build category actuals (expense)
    all_cat_ids = set(category_actuals.keys()) | set(cat_budget_map.keys())
    category_actuals_list = []
    for cat_id in all_cat_ids:
        actual = category_actuals.get(cat_id, {})
        actual_amount = actual.get("amount", Decimal(0))
        budget_amount = Decimal(str(cat_budget_map.get(cat_id, 0)))
        difference = budget_amount - actual_amount
        achievement_rate = (float(actual_amount) / float(budget_amount) * 100) if budget_amount > 0 else None

        category_actuals_list.append({
            "categoryId": cat_id,
            "categoryName": actual.get("categoryName", "") or _find_budget_name(cat_budgets, "categoryId", cat_id, "categoryName"),
            "budgetAmount": float(budget_amount),
            "actualAmount": float(actual_amount),
            "difference": float(difference),
            "achievementRate": round(achievement_rate, 1) if achievement_rate is not None else None,
        })

    # Build category income list
    category_income_list = [
        {
            "categoryId": cat_id,
            "categoryName": data["categoryName"],
            "actualAmount": float(data["amount"]),
        }
        for cat_id, data in category_income.items()
    ]

    # Build wallet actuals
    all_wallet_ids = set(wallet_actuals.keys()) | set(wallet_budget_map.keys())
    wallet_actuals_list = []
    for wid in all_wallet_ids:
        actual = wallet_actuals.get(wid, {})
        actual_amount = actual.get("amount", Decimal(0))
        budget_amount = Decimal(str(wallet_budget_map.get(wid, 0)))
        difference = budget_amount - actual_amount
        achievement_rate = (float(actual_amount) / float(budget_amount) * 100) if budget_amount > 0 else None

        wallet_actuals_list.append({
            "walletId": wid,
            "walletName": actual.get("walletName", "") or _find_budget_name(wallet_budgets, "walletId", wid, "walletName"),
            "budgetAmount": float(budget_amount),
            "actualAmount": float(actual_amount),
            "difference": float(difference),
            "achievementRate": round(achievement_rate, 1) if achievement_rate is not None else None,
        })

    return _response(200, {
        "yearMonth": year_month,
        "summary": {
            "totalIncome": float(total_income),
            "totalExpense": float(total_expense),
            "netBalance": float(total_income - total_expense),
        },
        "categoryActuals": category_actuals_list,
        "categoryIncome": category_income_list,
        "walletActuals": wallet_actuals_list,
    })


# --- Helpers ---

def _get_previous_month(year_month: str) -> str:
    """Get previous month in YYYY-MM format."""
    year, month = int(year_month[:4]), int(year_month[5:7])
    if month == 1:
        return f"{year - 1:04d}-12"
    return f"{year:04d}-{month - 1:02d}"


def _find_budget_name(budgets: list, id_field: str, id_value: str, name_field: str) -> str:
    """Find a name from budget list by ID."""
    for b in budgets:
        if b.get(id_field) == id_value:
            return b.get(name_field, "")
    return ""


def _response(status_code: int, body: dict | None):
    """Build HTTP response."""
    resp = {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
    }
    if body is not None:
        resp["body"] = json.dumps(body, default=str)
    return resp
