"""Stamp cache-bust query params on frontend HTML assets."""
import re
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR = REPO_ROOT / "frontend"
VERSION_FILE = FRONTEND_DIR / "js" / "version.js"


def main():
    match = re.search(r'APP_VERSION = "([^"]+)"', VERSION_FILE.read_text(encoding="utf-8"))
    if not match:
        print("ERROR: version not found")
        sys.exit(1)
    version = match.group(1)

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
        print(f"Stamped {html_file.name}")


if __name__ == "__main__":
    main()
