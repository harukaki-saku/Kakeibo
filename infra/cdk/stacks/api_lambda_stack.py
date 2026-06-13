"""API Gateway + Lambda Stack for Kakeibo."""
import aws_cdk as cdk
from aws_cdk import (
    Stack,
    CfnOutput,
    Duration,
    aws_lambda as lambda_,
    aws_apigatewayv2 as apigwv2,
    aws_apigatewayv2_integrations as integrations,
    aws_cognito as cognito,
    aws_dynamodb as dynamodb,
)
from constructs import Construct


class ApiLambdaStack(Stack):
    """Creates API Gateway HTTP API and Lambda functions."""

    def __init__(
        self,
        scope: Construct,
        construct_id: str,
        dynamodb_tables: dict,
        cognito_user_pool: cognito.IUserPool,
        **kwargs,
    ) -> None:
        super().__init__(scope, construct_id, **kwargs)

        # Common Lambda environment variables
        common_env = {
            "ENTRIES_TABLE": dynamodb_tables["entries"].table_name,
            "CATEGORIES_TABLE": dynamodb_tables["categories"].table_name,
            "WALLETS_TABLE": dynamodb_tables["wallets"].table_name,
            "MONTHLY_BALANCES_TABLE": dynamodb_tables["monthly_wallet_balances"].table_name,
            "CATEGORY_BUDGETS_TABLE": dynamodb_tables["category_budgets"].table_name,
            "WALLET_BUDGETS_TABLE": dynamodb_tables["wallet_budgets"].table_name,
            "COGNITO_USER_POOL_ID": cognito_user_pool.user_pool_id,
            "COGNITO_REGION": "ap-northeast-1",
        }

        # --- Lambda Functions ---
        entries_fn = self._create_lambda(
            "EntriesFunction", "entries", common_env
        )
        categories_fn = self._create_lambda(
            "CategoriesFunction", "categories", common_env
        )
        wallets_fn = self._create_lambda(
            "WalletsFunction", "wallets", common_env
        )
        budgets_fn = self._create_lambda(
            "BudgetsFunction", "budgets", common_env
        )

        # Grant DynamoDB permissions to all Lambda functions
        for fn in [entries_fn, categories_fn, wallets_fn, budgets_fn]:
            for table in dynamodb_tables.values():
                table.grant_read_write_data(fn)

        # Grant Cognito permissions to entries Lambda (for profile update)
        import aws_cdk.aws_iam as iam
        entries_fn.add_to_role_policy(
            iam.PolicyStatement(
                actions=["cognito-idp:ListUsers", "cognito-idp:AdminUpdateUserAttributes"],
                resources=[cognito_user_pool.user_pool_arn],
            )
        )

        # Grant GSI access for entries table
        entries_fn.add_to_role_policy(
            self._create_gsi_policy(dynamodb_tables["entries"])
        )
        wallets_fn.add_to_role_policy(
            self._create_gsi_policy(dynamodb_tables["entries"])
        )
        budgets_fn.add_to_role_policy(
            self._create_gsi_policy(dynamodb_tables["entries"])
        )

        # --- HTTP API ---
        cloudfront_domain = self.node.try_get_context("cloudfront_domain") or "*"

        self.http_api = apigwv2.HttpApi(
            self,
            "KakeiboHttpApi",
            api_name="kakeibo-api",
            cors_preflight=apigwv2.CorsPreflightOptions(
                allow_origins=[cloudfront_domain],
                allow_methods=[
                    apigwv2.CorsHttpMethod.GET,
                    apigwv2.CorsHttpMethod.POST,
                    apigwv2.CorsHttpMethod.PUT,
                    apigwv2.CorsHttpMethod.DELETE,
                    apigwv2.CorsHttpMethod.OPTIONS,
                ],
                allow_headers=["Authorization", "Content-Type"],
                max_age=Duration.days(1),
            ),
        )

        # --- Routes ---
        # Entries
        self._add_route("GET", "/entries", entries_fn)
        self._add_route("POST", "/entries", entries_fn)
        self._add_route("PUT", "/entries/{createdAt}", entries_fn)
        self._add_route("DELETE", "/entries/{createdAt}", entries_fn)
        self._add_route("PUT", "/profile/name", entries_fn)

        # Categories
        self._add_route("GET", "/categories", categories_fn)
        self._add_route("POST", "/categories", categories_fn)
        self._add_route("PUT", "/categories/{categoryId}", categories_fn)
        self._add_route("DELETE", "/categories/{categoryId}", categories_fn)

        # Wallets
        self._add_route("GET", "/wallets", wallets_fn)
        self._add_route("POST", "/wallets", wallets_fn)
        self._add_route("PUT", "/wallets/{walletId}", wallets_fn)
        self._add_route("DELETE", "/wallets/{walletId}", wallets_fn)
        self._add_route("GET", "/wallets/balances", wallets_fn)

        # Budgets
        self._add_route("GET", "/budgets", budgets_fn)
        self._add_route("PUT", "/budgets", budgets_fn)
        self._add_route("GET", "/budgets/actuals", budgets_fn)

        # --- Outputs ---
        CfnOutput(self, "ApiEndpoint", value=self.http_api.api_endpoint)

    def _create_lambda(
        self, id: str, handler_dir: str, environment: dict
    ) -> lambda_.Function:
        """Create a Lambda function with common settings."""
        return lambda_.Function(
            self,
            id,
            function_name=f"kakeibo-{handler_dir}",
            runtime=lambda_.Runtime.PYTHON_3_14,
            handler=f"{handler_dir}.handler.lambda_handler",
            code=lambda_.Code.from_asset("../../backend/lambda"),
            memory_size=128,
            timeout=Duration.seconds(29),
            environment=environment,
        )

    def _add_route(self, method: str, path: str, fn: lambda_.Function) -> None:
        """Add a route to the HTTP API."""
        http_method = getattr(apigwv2.HttpMethod, method)
        self.http_api.add_routes(
            path=path,
            methods=[http_method],
            integration=integrations.HttpLambdaIntegration(
                f"{method}{path.replace('/', '-').replace('{', '').replace('}', '')}",
                fn,
            ),
        )

    def _create_gsi_policy(self, table: dynamodb.ITable):
        """Create IAM policy for GSI access."""
        import aws_cdk.aws_iam as iam

        return iam.PolicyStatement(
            actions=["dynamodb:Query"],
            resources=[f"{table.table_arn}/index/*"],
        )
