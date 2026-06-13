"""Cognito Stack - User Pool with Google Federation."""
from aws_cdk import (
    Stack,
    CfnOutput,
    Duration,
    SecretValue,
    aws_cognito as cognito,
)
from constructs import Construct


class CognitoStack(Stack):
    """Creates Cognito User Pool with Google IdP federation."""

    def __init__(self, scope: Construct, construct_id: str, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)

        # --- User Pool ---
        self.user_pool = cognito.UserPool(
            self,
            "KakeiboUserPool",
            user_pool_name="kakeibo-user-pool",
            self_sign_up_enabled=True,
            sign_in_aliases=cognito.SignInAliases(email=True, username=True),
            auto_verify=cognito.AutoVerifiedAttrs(email=True),
            password_policy=cognito.PasswordPolicy(
                min_length=8,
                require_lowercase=True,
                require_uppercase=True,
                require_digits=True,
                require_symbols=False,
            ),
            account_recovery=cognito.AccountRecovery.EMAIL_ONLY,
            user_verification=cognito.UserVerificationConfig(
                email_subject="Kakeibo - メール確認コード",
                email_body="Kakeiboへの登録ありがとうございます。確認コード: {####}",
                email_style=cognito.VerificationEmailStyle.CODE,
            ),
        )

        # --- Google Identity Provider ---
        # Client ID and Secret should be provided via context or SSM
        google_client_id = self.node.try_get_context("google_client_id") or "PLACEHOLDER"
        google_client_secret = self.node.try_get_context("google_client_secret") or "PLACEHOLDER"

        google_idp = cognito.UserPoolIdentityProviderGoogle(
            self,
            "GoogleIdP",
            user_pool=self.user_pool,
            client_id=google_client_id,
            client_secret_value=SecretValue.unsafe_plain_text(google_client_secret),
            scopes=["openid", "email", "profile"],
            attribute_mapping=cognito.AttributeMapping(
                email=cognito.ProviderAttribute.GOOGLE_EMAIL,
            ),
        )

        # --- User Pool Domain (Hosted UI) ---
        domain_prefix = self.node.try_get_context("cognito_domain_prefix") or "kakeibo-app"
        self.user_pool_domain = self.user_pool.add_domain(
            "CognitoDomain",
            cognito_domain=cognito.CognitoDomainOptions(domain_prefix=domain_prefix),
        )

        # --- App Client ---
        # Callback/signout URLs will be updated after CloudFront deployment
        cloudfront_domain = self.node.try_get_context("cloudfront_domain") or "https://localhost:3000"

        self.user_pool_client = self.user_pool.add_client(
            "KakeiboAppClient",
            user_pool_client_name="kakeibo-web-client",
            generate_secret=False,
            auth_flows=cognito.AuthFlow(
                user_password=True,
                user_srp=True,
            ),
            o_auth=cognito.OAuthSettings(
                flows=cognito.OAuthFlows(authorization_code_grant=True),
                scopes=[
                    cognito.OAuthScope.OPENID,
                    cognito.OAuthScope.EMAIL,
                    cognito.OAuthScope.PROFILE,
                ],
                callback_urls=[f"{cloudfront_domain}/callback.html"],
                logout_urls=[f"{cloudfront_domain}/login.html"],
            ),
            supported_identity_providers=[
                cognito.UserPoolClientIdentityProvider.GOOGLE,
                cognito.UserPoolClientIdentityProvider.COGNITO,
            ],
            id_token_validity=Duration.hours(1),
            access_token_validity=Duration.hours(1),
            refresh_token_validity=Duration.days(30),
        )

        # Ensure Google IdP is created before the client references it
        self.user_pool_client.node.add_dependency(google_idp)

        # --- Outputs ---
        CfnOutput(self, "UserPoolId", value=self.user_pool.user_pool_id)
        CfnOutput(self, "UserPoolClientId", value=self.user_pool_client.user_pool_client_id)
        CfnOutput(
            self,
            "CognitoDomain",
            value=f"https://{domain_prefix}.auth.ap-northeast-1.amazoncognito.com",
        )
