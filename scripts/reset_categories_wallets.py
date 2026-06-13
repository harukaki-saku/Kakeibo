"""Delete all categories and wallets, then let the app auto-create with icons+colors on next access."""
import boto3

dynamodb = boto3.resource("dynamodb", region_name="ap-northeast-1")

# Clear categories
cat_table = dynamodb.Table("kakeibo-categories")
response = cat_table.scan()
items = response.get("Items", [])
with cat_table.batch_writer() as batch:
    for item in items:
        batch.delete_item(Key={"userId": item["userId"], "categoryId": item["categoryId"]})
print(f"Deleted {len(items)} categories")

# Clear wallets
wal_table = dynamodb.Table("kakeibo-wallets")
response = wal_table.scan()
items = response.get("Items", [])
with wal_table.batch_writer() as batch:
    for item in items:
        batch.delete_item(Key={"userId": item["userId"], "walletId": item["walletId"]})
print(f"Deleted {len(items)} wallets")

print("Done. Next time you access the app, defaults with icons+colors will be auto-created.")
