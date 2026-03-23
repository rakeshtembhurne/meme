# Meme Image Processor

AI-powered toolkit for analyzing, renaming, and processing meme/reaction images. Designed as a placeholder pipeline — drop images in, get structured output with backgrounds removed and descriptive filenames.

## What It Does

1. **Analyze & Rename** — Uses OpenRouter AI models (Gemini) to detect facial expressions and auto-rename images like `male-shocked-eyes-wide.jpg`
2. **Process** — Removes backgrounds (via `rembg`) and upscales images to a minimum 1280px longest side
3. **Output** — Clean PNGs with transparent backgrounds in `processed/`

## Setup

### Prerequisites

- [Bun](https://bun.sh) (for TypeScript scripts)
- [uv](https://docs.astral.sh/uv/) (for Python script)
- [rembg](https://github.com/danielgatis/rembg) CLI

### Install

```bash
# Bun dependencies
bun install

# Python dependencies (auto-managed by uv via inline metadata)
# No manual install needed — uv handles it at runtime
```

### Environment

Create a `.env` file:

```env
OPENROUTER_API_KEY=sk-or-...
```

## Usage

### Analyze & Rename Images (TypeScript)

```bash
bun run analyze-images.ts
```

Sends each image to Gemini via OpenRouter, gets a descriptive slug, renames the file.

### Analyze & Rename Images (Python)

```bash
uv run rename_images.py
```

Python equivalent with `uv` inline script dependencies — no `pyproject.toml` needed.

### Process Images (Background Removal + Upscale)

```bash
bun run process-images.ts
```

Runs `rembg` with the `birefnet-portrait` model, then upscales images smaller than 1280px using Lanczos3 resampling.

## Scripts

| Script | Language | Purpose |
|--------|----------|---------|
| `analyze-images.ts` | TypeScript/Bun | AI-based image renaming with retry logic |
| `process-images.ts` | TypeScript/Bun | Background removal + upscaling |
| `rename_images.py` | Python/uv | AI-based image renaming (Python version) |

## Project Structure

```
├── analyze-images.ts    # AI rename (TypeScript)
├── process-images.ts    # Background removal + upscale
├── rename_images.py     # AI rename (Python)
├── processed/           # Generated output (gitignored)
├── package.json         # Bun dependencies
├── tsconfig.json        # TypeScript config
└── CLAUDE.md            # Development conventions
```

## Notes

- Source images (`.jpg`, `.png`, `.webp`, etc.) are gitignored — place them in the root directory when needed
- Processed output goes to `processed/` (also gitignored)
- The Python script uses [uv inline script metadata](https://docs.astral.sh/uv/guides/scripts/) — dependencies are declared in the script itself, no separate `requirements.txt` needed
- Rate limiting is handled automatically with retries and backoff
