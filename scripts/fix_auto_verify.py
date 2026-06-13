"""Fix Cognito auto verification setting."""
import sys
from pathlib import Path

import boto3

sys.path.insert(0, str(Path(__file__).resolve().parent))
from env_local import require_env_local

env = require_env_local("COGNITO_USER_POOL_ID", "COGNITO_REGION")
client = boto3.client("cognito-idp", region_name=env["COGNITO_REGION"])

client.update_user_pool(
    UserPoolId=env["COGNITO_USER_POOL_ID"],
    AutoVerifiedAttributes=["email"],
    VerificationMessageTemplate={
        "DefaultEmailOption": "CONFIRM_WITH_CODE",
        "EmailMessage": "Kakeiboへの登録ありがとうございます。\n\n確認コード: {####}\n\nこのコードをアプリに入力してください。",
        "EmailSubject": "Kakeibo - メール確認コード",
    },
)

print("Auto verification (email) enabled and email template updated")
