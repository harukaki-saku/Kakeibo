"""DynamoDB Stack - 6 tables for Kakeibo."""
from aws_cdk import (
    Stack,
    RemovalPolicy,
    aws_dynamodb as dynamodb,
)
from constructs import Construct


class DynamoDbStack(Stack):
    """Creates all DynamoDB tables for Kakeibo."""

    def __init__(self, scope: Construct, construct_id: str, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)

        # --- Entry Table ---
        self.entries_table = dynamodb.Table(
            self,
            "EntriesTable",
            table_name="kakeibo-entries",
            partition_key=dynamodb.Attribute(
                name="userId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="createdAt", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.RETAIN,
        )

        # GSI: yearMonth-index (PK: yearMonthUserId, SK: createdAt)
        self.entries_table.add_global_secondary_index(
            index_name="yearMonth-index",
            partition_key=dynamodb.Attribute(
                name="yearMonthUserId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="createdAt", type=dynamodb.AttributeType.STRING
            ),
        )

        # GSI: walletId-date-index (PK: walletId, SK: date)
        self.entries_table.add_global_secondary_index(
            index_name="walletId-date-index",
            partition_key=dynamodb.Attribute(
                name="walletId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="date", type=dynamodb.AttributeType.STRING
            ),
        )

        # --- Category Table ---
        self.categories_table = dynamodb.Table(
            self,
            "CategoriesTable",
            table_name="kakeibo-categories",
            partition_key=dynamodb.Attribute(
                name="userId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="categoryId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.RETAIN,
        )

        # --- Wallet Table ---
        self.wallets_table = dynamodb.Table(
            self,
            "WalletsTable",
            table_name="kakeibo-wallets",
            partition_key=dynamodb.Attribute(
                name="userId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="walletId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.RETAIN,
        )

        # --- MonthlyWalletBalance Table ---
        self.monthly_wallet_balances_table = dynamodb.Table(
            self,
            "MonthlyWalletBalancesTable",
            table_name="kakeibo-monthly-wallet-balances",
            partition_key=dynamodb.Attribute(
                name="userId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="yearMonth#walletId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.RETAIN,
        )

        # --- CategoryBudget Table ---
        self.category_budgets_table = dynamodb.Table(
            self,
            "CategoryBudgetsTable",
            table_name="kakeibo-category-budgets",
            partition_key=dynamodb.Attribute(
                name="userId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="yearMonth#categoryId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.RETAIN,
        )

        # --- WalletBudget Table ---
        self.wallet_budgets_table = dynamodb.Table(
            self,
            "WalletBudgetsTable",
            table_name="kakeibo-wallet-budgets",
            partition_key=dynamodb.Attribute(
                name="userId", type=dynamodb.AttributeType.STRING
            ),
            sort_key=dynamodb.Attribute(
                name="yearMonth#walletId", type=dynamodb.AttributeType.STRING
            ),
            billing_mode=dynamodb.BillingMode.PAY_PER_REQUEST,
            removal_policy=RemovalPolicy.RETAIN,
        )

    @property
    def tables(self) -> dict:
        """Return all tables as a dictionary for cross-stack references."""
        return {
            "entries": self.entries_table,
            "categories": self.categories_table,
            "wallets": self.wallets_table,
            "monthly_wallet_balances": self.monthly_wallet_balances_table,
            "category_budgets": self.category_budgets_table,
            "wallet_budgets": self.wallet_budgets_table,
        }
