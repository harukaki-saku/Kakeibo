"""Deploy script - auto-increments patch version and uploads frontend."""
import re
import subprocess
import sys
from pathlib import Path

from env_local import load_env_local, require_env_local

REPO_ROOT = Path(__file__).resolve().parent.parent
VERSION_FILE = REPO_ROOT / "frontend" / "js" / "version.js"
FRONTEND_DIR = REPO_ROOT / "frontend"
CONFIG_LOCAL_FILE = FRONTEND_DIR / "js" / "config.local.js"
CDK_DIR = REPO_ROOT / "infra" / "cdk"


def increment_patch():
    """Read version.js, increment patch number, write back."""
    with open(VERSION_FILE, "r", encoding="utf-8") as f:
        content = f.read()

    match = re.search(r'APP_VERSION = "(\d+)\.(\d+)\.(\d+)"', content)
    if not match:
        print("ERROR: Could not find version in version.js")
        sys.exit(1)

    major, minor, patch = int(match.group(1)), int(match.group(2)), int(match.group(3))
    new_patch = patch + 1
    new_version = f"{major}.{minor}.{new_patch}"

    new_content = re.sub(
        r'APP_VERSION = "\d+\.\d+\.\d+"',
        f'APP_VERSION = "{new_version}"',
        content,
    )

    with open(VERSION_FILE, "w", encoding="utf-8") as f:
        f.write(new_content)

    print(f"Version: {major}.{minor}.{patch} -> {new_version}")
    return new_version


def stamp_cache_bust(version: str):
    """Append version query to static asset URLs in HTML files."""
    for html_file in FRONTEND_DIR.glob("*.html"):
        content = html_file.read_text(encoding="utf-8")
        content = re.sub(
            r'(href="css/[^"]+\.css)(?:\?v=[^"]*)?"',
            rf'\1?v={version}"',
            content,
        )
        content = re.sub(
            r'(src="js/[^"]+\.js)(?:\?v=[^"]*)?"',
            rf'\1?v={version}"',
            content,
        )
        html_file.write_text(content, encoding="utf-8")
    print(f"Cache bust: HTML assets stamped with v={version}")


def sync_config_local_from_env():
    """Write frontend/js/config.local.js from .env.local before deploy."""
    env = require_env_local(
        "COGNITO_REGION",
        "COGNITO_USER_POOL_ID",
        "COGNITO_CLIENT_ID",
        "COGNITO_DOMAIN",
        "API_BASE_URL",
        "APP_URL",
    )
    content = f"""/**
 * Local / deploy overrides (gitignored).
 * Auto-generated from .env.local by scripts/deploy.py
 */
const CONFIG_LOCAL = {{
  COGNITO_REGION: "{env['COGNITO_REGION']}",
  COGNITO_USER_POOL_ID: "{env['COGNITO_USER_POOL_ID']}",
  COGNITO_CLIENT_ID: "{env['COGNITO_CLIENT_ID']}",
  COGNITO_DOMAIN: "{env['COGNITO_DOMAIN']}",
  API_BASE_URL: "{env['API_BASE_URL']}",
  APP_URL: "{env['APP_URL']}",
}};
"""
    CONFIG_LOCAL_FILE.write_text(content, encoding="utf-8")
    print("Synced config.local.js from .env.local")


def deploy_frontend():
    """Sync frontend to S3 and invalidate CloudFront."""
    env = require_env_local("DEPLOY_S3_BUCKET", "DEPLOY_CLOUDFRONT_ID")
    s3_bucket = env["DEPLOY_S3_BUCKET"]
    distribution_id = env["DEPLOY_CLOUDFRONT_ID"]

    print("Uploading to S3...")
    subprocess.run(
        ["aws", "s3", "sync", str(FRONTEND_DIR), f"s3://{s3_bucket}/", "--delete"],
        check=True,
    )

    print("Invalidating CloudFront cache...")
    subprocess.run(
        ["aws", "cloudfront", "create-invalidation",
         "--distribution-id", distribution_id,
         "--paths", "/*"],
        check=True,
    )


def deploy_backend():
    """Deploy CDK stack."""
    print("Deploying Lambda (CDK)...")
    subprocess.run(
        ["powershell", "-ExecutionPolicy", "Bypass", "-Command",
         "cdk deploy KakeiboApi --require-approval never"],
        cwd=CDK_DIR,
        check=True,
    )


if __name__ == "__main__":
    version = increment_patch()
    stamp_cache_bust(version)
    sync_config_local_from_env()

    if "--backend" in sys.argv:
        deploy_backend()

    deploy_frontend()
    print(f"\n✓ Deployed v{version}")
