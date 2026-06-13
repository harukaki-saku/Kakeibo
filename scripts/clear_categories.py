"""Delete all items from kakeibo-categories table."""
import boto3

table = boto3.resource("dynamodb", region_name="ap-northeast-1").Table("kakeibo-categories")

response = table.scan()
items = response.get("Items", [])

with table.batch_writer() as batch:
    for item in items:
        batch.delete_item(Key={"userId": item["userId"], "categoryId": item["categoryId"]})

print(f"Deleted {len(items)} items from kakeibo-categories")
