"""Load key/value pairs from .env.local (gitignored)."""
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
ENV_LOCAL_PATH = REPO_ROOT / ".env.local"


def load_env_local() -> dict[str, str]:
    """Parse .env.local into a dict. Returns empty dict if missing."""
    if not ENV_LOCAL_PATH.exists():
        return {}

    env: dict[str, str] = {}
    for line in ENV_LOCAL_PATH.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if "=" not in line:
            continue
        key, _, value = line.partition("=")
        env[key.strip()] = value.strip()
    return env


def require_env_local(*keys: str) -> dict[str, str]:
    """Load .env.local and raise if any key is missing."""
    env = load_env_local()
    missing = [k for k in keys if not env.get(k)]
    if missing:
        raise SystemExit(
            f"Missing in {ENV_LOCAL_PATH}: {', '.join(missing)}\n"
            "Copy .env.example to .env.local and fill in your values."
        )
    return env
