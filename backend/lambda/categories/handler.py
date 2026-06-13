"""Category CRUD Lambda handler."""
import json
import os
import uuid

from shared.auth import verify_token, TokenVerificationError
from shared.db import (
    query_by_partition_key,
    put_item,
    update_item,
    delete_item,
    get_item,
    now_iso,
    DynamoDBError,
)

TABLE_NAME = os.environ.get("CATEGORIES_TABLE", "kakeibo-categories")


def lambda_handler(event, context):
    """Route requests to appropriate handler."""
    try:
        headers = event.get("headers", {})
        auth_header = headers.get("authorization", "")
        user_id = verify_token(auth_header)
    except TokenVerificationError as e:
        return _response(401, {"error": "UNAUTHORIZED", "message": "Invalid or expired token"})

    method = event.get("requestContext", {}).get("http", {}).get("method", "")
    path = event.get("rawPath", "")

    try:
        if method == "GET" and path == "/categories":
            return _get_categories(user_id)
        elif method == "POST" and path == "/categories":
            body = json.loads(event.get("body", "{}"))
            return _create_category(user_id, body)
        elif method == "PUT" and "/categories/" in path:
            category_id = event.get("pathParameters", {}).get("categoryId", "")
            body = json.loads(event.get("body", "{}"))
            return _update_category(user_id, category_id, body)
        elif method == "DELETE" and "/categories/" in path:
            category_id = event.get("pathParameters", {}).get("categoryId", "")
            return _delete_category(user_id, category_id)
        else:
            return _response(404, {"error": "NOT_FOUND", "message": "Route not found"})
    except DynamoDBError as e:
        return _response(500, {"error": "INTERNAL_ERROR", "message": str(e)})


def _get_categories(user_id: str):
    """GET /categories - List all categories for the user."""
    items = query_by_partition_key(TABLE_NAME, "userId", user_id)

    # If no categories exist, create defaults for first-time user
    if not items:
        items = _create_default_categories(user_id)

    # Sort by sortOrder
    items.sort(key=lambda x: x.get("sortOrder", 0))
    return _response(200, {"categories": items})


def _create_default_categories(user_id: str) -> list:
    """Create default categories for a new user."""
    defaults = [
        # (name, categoryType, icon, iconColor)
        ("食費", "expense", "fork-knife", "#ef4444"),
        ("日用品", "expense", "bottle", "#f97316"),
        ("交通費", "expense", "train", "#3b82f6"),
        ("住居費", "expense", "house", "#84cc16"),
        ("水道光熱費", "expense", "lightbulb", "#f59e0b"),
        ("通信費", "expense", "smartphone", "#06b6d4"),
        ("医療費", "expense", "pill", "#22c55e"),
        ("保険料", "expense", "clipboard", "#6366f1"),
        ("教育費", "expense", "pencil", "#8b5cf6"),
        ("娯楽費", "expense", "music", "#ec4899"),
        ("衣服費", "expense", "shirt", "#a855f7"),
        ("その他", "expense", "paperclip", "#78716c"),
        ("給与", "income", "money-bag", "#14b8a6"),
        ("その他収入", "income", "gift", "#d946ef"),
    ]
    now = now_iso()
    items = []
    for i, (name, cat_type, icon, icon_color) in enumerate(defaults):
        item = {
            "userId": user_id,
            "categoryId": str(uuid.uuid4()),
            "name": name,
            "categoryType": cat_type,
            "icon": icon,
            "iconColor": icon_color,
            "sortOrder": i,
            "createdAt": now,
            "updatedAt": now,
        }
        put_item(TABLE_NAME, item)
        items.append(item)
    return items


def _create_category(user_id: str, body: dict):
    """POST /categories - Create a new category."""
    name = body.get("name", "").strip()
    if not name or len(name) > 100:
        return _response(400, {
            "error": "VALIDATION_ERROR",
            "message": "name is required and must be 1-100 characters",
        })

    category_type = body.get("categoryType", "expense")
    if category_type not in ("expense", "income"):
        return _response(400, {
            "error": "VALIDATION_ERROR",
            "message": "categoryType must be 'expense' or 'income'",
        })

    # Get current max sortOrder
    existing = query_by_partition_key(TABLE_NAME, "userId", user_id)
    max_sort = max((item.get("sortOrder", 0) for item in existing), default=-1)

    now = now_iso()
    item = {
        "userId": user_id,
        "categoryId": str(uuid.uuid4()),
        "name": name,
        "categoryType": category_type,
        "icon": body.get("icon", "tag"),
        "iconColor": body.get("iconColor", "#64748b"),
        "sortOrder": max_sort + 1,
        "createdAt": now,
        "updatedAt": now,
    }
    put_item(TABLE_NAME, item)
    return _response(201, {"category": item})


def _update_category(user_id: str, category_id: str, body: dict):
    """PUT /categories/{categoryId} - Update a category."""
    # Verify ownership
    existing = get_item(TABLE_NAME, {"userId": user_id, "categoryId": category_id})
    if not existing:
        return _response(404, {"error": "NOT_FOUND", "message": "Category not found"})
    if existing.get("userId") != user_id:
        return _response(403, {"error": "FORBIDDEN", "message": "Access denied"})

    name = body.get("name", "").strip()
    if not name or len(name) > 100:
        return _response(400, {
            "error": "VALIDATION_ERROR",
            "message": "name is required and must be 1-100 characters",
        })

    update_fields = {"name": name, "updatedAt": now_iso()}

    # Optional categoryType update
    if "categoryType" in body:
        cat_type = body["categoryType"]
        if cat_type in ("expense", "income"):
            update_fields["categoryType"] = cat_type

    # Optional icon update
    if "icon" in body:
        update_fields["icon"] = body["icon"]

    # Optional iconColor update
    if "iconColor" in body:
        update_fields["iconColor"] = body["iconColor"]

    # Optional sortOrder update
    if "sortOrder" in body:
        update_fields["sortOrder"] = int(body["sortOrder"])

    result = update_item(
        TABLE_NAME,
        {"userId": user_id, "categoryId": category_id},
        update_fields,
    )
    return _response(200, {"category": result})


def _delete_category(user_id: str, category_id: str):
    """DELETE /categories/{categoryId} - Delete a category."""
    existing = get_item(TABLE_NAME, {"userId": user_id, "categoryId": category_id})
    if not existing:
        return _response(404, {"error": "NOT_FOUND", "message": "Category not found"})
    if existing.get("userId") != user_id:
        return _response(403, {"error": "FORBIDDEN", "message": "Access denied"})

    delete_item(TABLE_NAME, {"userId": user_id, "categoryId": category_id})
    return _response(204, None)


def _response(status_code: int, body: dict | None):
    """Build HTTP response."""
    resp = {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
    }
    if body is not None:
        resp["body"] = json.dumps(body, default=str)
    return resp
