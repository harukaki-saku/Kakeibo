"""Fix Cognito email template with HTML body."""
import sys
from pathlib import Path

import boto3

sys.path.insert(0, str(Path(__file__).resolve().parent))
from env_local import require_env_local

env = require_env_local("COGNITO_USER_POOL_ID", "COGNITO_REGION")
client = boto3.client("cognito-idp", region_name=env["COGNITO_REGION"])

html_body = """<html>
<body style="font-family: sans-serif; padding: 20px;">
<h2>Kakeibo - メール確認</h2>
<p>Kakeiboへの登録ありがとうございます。</p>
<p>確認コード: <strong style="font-size: 24px; letter-spacing: 4px;">{####}</strong></p>
<p>このコードをアプリに入力してください。</p>
</body>
</html>"""

client.update_user_pool(
    UserPoolId=env["COGNITO_USER_POOL_ID"],
    AutoVerifiedAttributes=["email"],
    EmailVerificationMessage=html_body,
    EmailVerificationSubject="Kakeibo - メール確認コード",
)

print("Email template updated with HTML body")
