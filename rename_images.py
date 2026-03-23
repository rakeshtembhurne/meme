# /// script
# requires-python = ">=3.10"
# dependencies = [
#     "requests",
# ]
# ///
import os
import sys
import base64
import requests
import time

OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY", "")
FOLDER = os.path.dirname(os.path.abspath(__file__))
SUPPORTED_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"}


def encode_image(filepath):
    with open(filepath, "rb") as f:
        return base64.b64encode(f.read()).decode("utf-8")


def analyze_image(filepath):
    ext = os.path.splitext(filepath)[1].lower()
    mime = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".gif": "image/gif",
        ".bmp": "image/bmp",
    }.get(ext, "image/jpeg")

    b64 = encode_image(filepath)

    try:
        resp = requests.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {OPENROUTER_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": "openrouter/free",
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "text",
                                "text": (
                                    "Analyze this headshot/portrait image for an AI video generator. "
                                    "Reply with ONLY a short filename-safe string (lowercase, hyphens, no spaces, no extension). "
                                    "Format: expression-action-detail. Example: surprised-looking-back-hand-on-chin. "
                                    "Cover: facial expression, pose/action, notable details (glasses, hand gesture, mouth open, etc). "
                                    "Max 5-6 hyphen-separated words."
                                ),
                            },
                            {
                                "type": "image_url",
                                "image_url": {"url": f"data:{mime};base64,{b64}"},
                            },
                        ],
                    }
                ],
                "max_tokens": 150,
            },
            timeout=60,
        )
        if resp.status_code == 200:
            desc = resp.json()["choices"][0]["message"]["content"].strip()
            desc = "".join(c for c in desc.replace(" ", "-") if c.isalnum() or c == "-")
            while "--" in desc:
                desc = desc.replace("--", "-")
            return desc.strip("-")
        print(f"  API error {resp.status_code}: {resp.text[:200]}")
    except Exception as e:
        print(f"  Error: {e}")
    return None


def main():
    if not OPENROUTER_API_KEY:
        print("ERROR: OPENROUTER_API_KEY not set.")
        print("Usage: OPENROUTER_API_KEY=sk-xxx uv run rename_images.py")
        sys.exit(1)

    files = sorted(
        f
        for f in os.listdir(FOLDER)
        if os.path.splitext(f)[1].lower() in SUPPORTED_EXT and f != "rename_images.py"
    )
    print(f"Found {len(files)} images.\n")

    renames = []
    for i, fname in enumerate(files):
        path = os.path.join(FOLDER, fname)
        print(f"[{i + 1}/{len(files)}] {fname}")
        desc = analyze_image(path)
        if desc:
            ext = os.path.splitext(fname)[1].lower()
            new = f"{desc}{ext}"
            c = 1
            while os.path.exists(os.path.join(FOLDER, new)) and new != fname:
                new = f"{desc}-{c}{ext}"
                c += 1
            renames.append((fname, new))
            print(f"  -> {new}")
        else:
            print(f"  -> SKIPPED")
        if i < len(files) - 1:
            time.sleep(1)

    print(f"\n{'=' * 50}\nRenaming {len(renames)} files...")
    for old, new in renames:
        os.rename(os.path.join(FOLDER, old), os.path.join(FOLDER, new))
        print(f"  {old} -> {new}")
    print(f"\nDone! {len(renames)}/{len(files)} renamed.")


if __name__ == "__main__":
    main()
