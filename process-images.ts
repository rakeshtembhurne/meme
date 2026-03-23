import sharp from "sharp";
import { readdir } from "node:fs/promises";
import { join, extname, basename } from "node:path";

const SRC_DIR = "/Users/rakesh/Downloads/meme";
const OUT_DIR = join(SRC_DIR, "processed");
const REMBG = "/Users/rakesh/Downloads/meme/.venv/bin/rembg";
const MODEL = "birefnet-portrait";
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const MIN_LONGEST_SIDE = 1280;

async function removeBackground(inputPath: string, outputPath: string): Promise<void> {
  const proc = Bun.spawn([REMBG, "i", "-m", MODEL, inputPath, outputPath], {
    stderr: "pipe",
    stdout: "pipe",
  });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    const stderr = await new Response(proc.stderr).text();
    throw new Error(`rembg failed (exit ${exitCode}): ${stderr.slice(0, 200)}`);
  }
}

async function upscaleImage(pngPath: string): Promise<void> {
  const meta = await sharp(pngPath).metadata();
  const w = meta.width || 0;
  const h = meta.height || 0;
  const longest = Math.max(w, h);

  if (longest >= MIN_LONGEST_SIDE) return;

  const scale = MIN_LONGEST_SIDE / longest;
  const newW = Math.round(w * scale);
  const newH = Math.round(h * scale);

  const tmpPath = pngPath + ".tmp";
  await sharp(pngPath)
    .resize(newW, newH, {
      kernel: sharp.kernel.lanczos3,
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ quality: 100, compressionLevel: 6 })
    .toFile(tmpPath);

  await Bun.write(pngPath, Bun.file(tmpPath));
  await Bun.$`rm ${tmpPath}`;
}

async function main() {
  await Bun.$`rm -rf ${join(SRC_DIR, "test-birefnet")}`;
  await Bun.$`mkdir -p ${OUT_DIR}`;

  const entries = await readdir(SRC_DIR);
  const images = entries
    .filter((f) => IMAGE_EXTENSIONS.has(extname(f).toLowerCase()))
    .filter((f) => !f.startsWith("."))
    .sort();

  console.log(`Processing ${images.length} images with ${MODEL}...\n`);

  let success = 0;
  let failed = 0;

  for (let i = 0; i < images.length; i++) {
    const filename = images[i];
    const inputPath = join(SRC_DIR, filename);
    const name = basename(filename, extname(filename));
    const outputPath = join(OUT_DIR, `${name}.png`);

    // Skip if already processed
    const outputFile = Bun.file(outputPath);
    if (await outputFile.exists()) {
      console.log(`  -> already done, skipping`);
      success++;
      continue;
    }

    console.log(`[${i + 1}/${images.length}] ${filename}`);

    try {
      await removeBackground(inputPath, outputPath);
      const before = await sharp(outputPath).metadata();
      await upscaleImage(outputPath);
      const after = await sharp(outputPath).metadata();
      console.log(`  -> ${before.width}x${before.height} -> ${after.width}x${after.height}`);
      success++;
    } catch (err: any) {
      console.error(`  FAILED: ${err.message}`);
      failed++;
    }
  }

  console.log(`\n=== DONE ===`);
  console.log(`Success: ${success}, Failed: ${failed}`);
  console.log(`Output: ${OUT_DIR}`);
}

main().catch(console.error);
