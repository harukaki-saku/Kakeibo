"""Remove name mapping from Google IdP to prevent overwriting user's display name."""
import sys
from pathlib import Path

import boto3

sys.path.insert(0, str(Path(__file__).resolve().parent))
from env_local import require_env_local

env = require_env_local("COGNITO_USER_POOL_ID", "COGNITO_REGION")
client = boto3.client("cognito-idp", region_name=env["COGNITO_REGION"])

client.update_identity_provider(
    UserPoolId=env["COGNITO_USER_POOL_ID"],
    ProviderName="Google",
    AttributeMapping={
        "email": "email",
        "username": "sub",
    },
)

print("Google IdP attribute mapping updated: removed 'name' mapping")
print("Now Google login will not overwrite the user's display name")
