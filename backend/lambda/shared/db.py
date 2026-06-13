"""DynamoDB operations helper module."""
import os
from datetime import datetime, timezone
from typing import Any

import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError


class DynamoDBError(Exception):
    """Base exception for DynamoDB operations."""
    pass


class ItemNotFoundError(DynamoDBError):
    """Raised when an item is not found."""
    pass


def _get_resource():
    """Get DynamoDB resource (supports local testing with endpoint override)."""
    endpoint = os.environ.get("DYNAMODB_ENDPOINT")
    if endpoint:
        return boto3.resource("dynamodb", endpoint_url=endpoint)
    return boto3.resource("dynamodb")


def get_table(table_name: str):
    """Get a DynamoDB table reference."""
    return _get_resource().Table(table_name)


def now_iso() -> str:
    """Return current UTC time in ISO 8601 format."""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def query_by_partition_key(
    table_name: str,
    pk_name: str,
    pk_value: str,
    index_name: str | None = None,
    sk_name: str | None = None,
    sk_value: str | None = None,
    sk_begins_with: str | None = None,
) -> list[dict]:
    """Query items by partition key with optional sort key condition."""
    table = get_table(table_name)

    key_condition = Key(pk_name).eq(pk_value)
    if sk_name and sk_value:
        key_condition = key_condition & Key(sk_name).eq(sk_value)
    elif sk_name and sk_begins_with:
        key_condition = key_condition & Key(sk_name).begins_with(sk_begins_with)

    kwargs: dict[str, Any] = {"KeyConditionExpression": key_condition}
    if index_name:
        kwargs["IndexName"] = index_name

    items = []
    response = table.query(**kwargs)
    items.extend(response.get("Items", []))

    # Handle pagination
    while "LastEvaluatedKey" in response:
        kwargs["ExclusiveStartKey"] = response["LastEvaluatedKey"]
        response = table.query(**kwargs)
        items.extend(response.get("Items", []))

    return items


def put_item(table_name: str, item: dict) -> dict:
    """Put a single item into DynamoDB."""
    table = get_table(table_name)
    try:
        table.put_item(Item=item)
        return item
    except ClientError as e:
        raise DynamoDBError(f"PutItem failed: {e.response['Error']['Message']}")


def update_item(
    table_name: str,
    key: dict,
    update_fields: dict,
) -> dict:
    """Update specific fields of an item."""
    table = get_table(table_name)

    update_expression_parts = []
    expression_values = {}
    expression_names = {}

    for field, value in update_fields.items():
        safe_name = f"#{field}"
        safe_value = f":{field}"
        update_expression_parts.append(f"{safe_name} = {safe_value}")
        expression_values[safe_value] = value
        expression_names[safe_name] = field

    try:
        response = table.update_item(
            Key=key,
            UpdateExpression="SET " + ", ".join(update_expression_parts),
            ExpressionAttributeValues=expression_values,
            ExpressionAttributeNames=expression_names,
            ReturnValues="ALL_NEW",
        )
        return response.get("Attributes", {})
    except ClientError as e:
        raise DynamoDBError(f"UpdateItem failed: {e.response['Error']['Message']}")


def delete_item(table_name: str, key: dict) -> None:
    """Delete a single item from DynamoDB."""
    table = get_table(table_name)
    try:
        table.delete_item(Key=key)
    except ClientError as e:
        raise DynamoDBError(f"DeleteItem failed: {e.response['Error']['Message']}")


def get_item(table_name: str, key: dict) -> dict | None:
    """Get a single item by key. Returns None if not found."""
    table = get_table(table_name)
    try:
        response = table.get_item(Key=key)
        return response.get("Item")
    except ClientError as e:
        raise DynamoDBError(f"GetItem failed: {e.response['Error']['Message']}")


def transact_write_items(items: list[dict]) -> None:
    """
    Execute a DynamoDB TransactWriteItems operation.

    Each item in the list should be a dict with one key:
    - "Put": {"TableName": ..., "Item": ...}
    - "Delete": {"TableName": ..., "Key": ...}
    """
    client = boto3.client("dynamodb")
    # Convert to low-level format if needed
    resource = _get_resource()

    # Use resource-level transaction
    try:
        resource.meta.client.transact_write_items(TransactItems=items)
    except ClientError as e:
        raise DynamoDBError(f"TransactWriteItems failed: {e.response['Error']['Message']}")


def batch_delete_items(table_name: str, keys: list[dict]) -> None:
    """Delete multiple items in batches of 25."""
    table = get_table(table_name)
    with table.batch_writer() as batch:
        for key in keys:
            batch.delete_item(Key=key)
