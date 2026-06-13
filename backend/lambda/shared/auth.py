"""JWT verification module for Cognito ID tokens."""
import json
import os
import time
import urllib.request
from functools import lru_cache

from jose import jwt, JWTError


class TokenVerificationError(Exception):
    """Raised when token verification fails."""
    pass


@lru_cache(maxsize=1)
def _get_jwks() -> dict:
    """Fetch and cache JWKS from Cognito endpoint."""
    region = os.environ.get("COGNITO_REGION", "ap-northeast-1")
    user_pool_id = os.environ["COGNITO_USER_POOL_ID"]
    jwks_url = (
        f"https://cognito-idp.{region}.amazonaws.com/{user_pool_id}/"
        ".well-known/jwks.json"
    )
    with urllib.request.urlopen(jwks_url) as response:
        return json.loads(response.read().decode("utf-8"))


def _get_signing_key(token: str) -> dict:
    """Get the signing key matching the token's kid."""
    headers = jwt.get_unverified_headers(token)
    kid = headers.get("kid")
    if not kid:
        raise TokenVerificationError("Token missing kid header")

    jwks = _get_jwks()
    for key in jwks.get("keys", []):
        if key["kid"] == kid:
            return key

    raise TokenVerificationError(f"Unable to find matching key for kid: {kid}")


def verify_token(authorization_header: str) -> str:
    """
    Verify Cognito ID token and return userId (sub claim).

    Args:
        authorization_header: The Authorization header value (e.g. "Bearer xxx")

    Returns:
        userId (sub claim from the token)

    Raises:
        TokenVerificationError: If verification fails
    """
    if not authorization_header:
        raise TokenVerificationError("Missing Authorization header")

    parts = authorization_header.split(" ")
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise TokenVerificationError("Invalid Authorization header format")

    token = parts[1]
    region = os.environ.get("COGNITO_REGION", "ap-northeast-1")
    user_pool_id = os.environ["COGNITO_USER_POOL_ID"]
    issuer = f"https://cognito-idp.{region}.amazonaws.com/{user_pool_id}"

    try:
        key = _get_signing_key(token)
        claims = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            audience=None,
            issuer=issuer,
            options={
                "verify_aud": False,
                "verify_exp": True,
                "verify_at_hash": False,
            },
        )
    except JWTError as e:
        print(f"[AUTH] JWT decode error: {e}")
        raise TokenVerificationError(f"JWT verification failed: {str(e)}")

    # Verify token_use (Cognito native tokens have "id", Hosted UI tokens may not)
    token_use = claims.get("token_use")
    if token_use and token_use != "id":
        raise TokenVerificationError("Token is not an ID token")

    # Verify expiration (double-check)
    if claims.get("exp", 0) < time.time():
        raise TokenVerificationError("Token has expired")

    user_id = claims.get("sub")
    if not user_id:
        raise TokenVerificationError("Token missing sub claim")

    return user_id
