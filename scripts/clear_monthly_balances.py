"""Clear all MonthlyWalletBalance cache to force recalculation."""
import boto3

dynamodb = boto3.resource("dynamodb", region_name="ap-northeast-1")
table = dynamodb.Table("kakeibo-monthly-wallet-balances")

response = table.scan()
items = response.get("Items", [])
while "LastEvaluatedKey" in response:
    response = table.scan(ExclusiveStartKey=response["LastEvaluatedKey"])
    items.extend(response.get("Items", []))

print(f"Found {len(items)} cached monthly balance records")

with table.batch_writer() as batch:
    for item in items:
        batch.delete_item(Key={
            "userId": item["userId"],
            "yearMonth#walletId": item["yearMonth#walletId"],
        })

print(f"Deleted {len(items)} records. Balances will be recalculated on next access.")
