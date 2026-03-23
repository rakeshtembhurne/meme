import { readdir, rename } from "node:fs/promises";
import { join, extname } from "node:path";

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
if (!OPENROUTER_API_KEY) {
  console.error("Set OPENROUTER_API_KEY in .env");
  process.exit(1);
}

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"]);
const MODELS = [
  "google/gemini-2.0-flash-lite-001",
  "google/gemini-2.0-flash-001",
  "google/gemini-2.5-flash",
];

const SYSTEM_PROMPT = `You are an image analyst for a video creation tool. Analyze the image and return a SHORT filename slug (lowercase, hyphens, no extension) that describes:
1. Gender: male / female / group / unknown
2. Expression: laughing, angry, crying, confused, shocked, smirking, surprised, disgusted, thinking, facepalm, eye-roll, sarcastic, happy, sad, scared, bored, excited, proud, shy, nervous, etc.
3. Action or context (if any): pointing, thumbs-up, shrugging, celebrating, arguing, etc.

Format: gender-expression-action (omit action if none)

Examples:
- male-angry-fist-shaking
- female-laughing-hysterically
- male-confused-head-scratch
- female-crying-tears
- male-shocked-jaw-drop
- female-smirking-evil-grin
- male-facepalm
- female-eye-roll
- male-sarcastic-clapping
- group-arguing
- male-thinking-chin-stroke
- female-proud-arms-crossed

Rules:
- Keep it under 5 words worth of info
- Use only lowercase letters and hyphens
- Be specific about the expression - this is for picking the RIGHT image for a video scene
- If it's a meme/comic style image, note that too
- If multiple people, use "group" gender prefix
- Focus on the DOMINANT expression in the image

Return ONLY the slug, nothing else.`;

const MAX_RETRIES = 3;
const RETRY_DELAY = 10000; // 10 seconds

async function callModel(model: string, base64: string, mimeType: string): Promise<string> {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    const err = new Error(`HTTP ${res.status}: ${errText.slice(0, 200)}`);
    (err as any).status = res.status;
    throw err;
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || "";
}

async function analyzeImage(imagePath: string): Promise<string> {
  const file = Bun.file(imagePath);
  const buffer = await file.arrayBuffer();
  const base64 = Buffer.from(buffer).toString("base64");
  const ext = extname(imagePath).toLowerCase().replace(".", "");
  const mimeMap: Record<string, string> = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
    gif: "image/gif", webp: "image/webp", bmp: "image/bmp",
  };
  const mimeType = mimeMap[ext] || "image/jpeg";

  for (const model of MODELS) {
    for (let retry = 0; retry < MAX_RETRIES; retry++) {
      try {
        console.log(`  Trying ${model}${retry > 0 ? ` (retry ${retry})` : ""}...`);
        const slug = await callModel(model, base64, mimeType);
        if (slug) {
          console.log(`  -> Got: ${slug}`);
          return slug
            .replace(/[`"'{}\[\]()]/g, "")
            .replace(/\s+/g, "-")
            .replace(/[^a-z0-9-]/g, "")
            .replace(/-+/g, "-")
            .replace(/^-|-$/g, "");
        }
        break; // empty response, try next model
      } catch (err: any) {
        if (err.status === 429 && retry < MAX_RETRIES - 1) {
          console.log(`  Rate limited, waiting ${RETRY_DELAY / 1000}s...`);
          await Bun.sleep(RETRY_DELAY);
          continue;
        }
        console.warn(`  ${model} failed: ${err.message.slice(0, 120)}`);
        break; // try next model
      }
    }
  }
  throw new Error("All models exhausted");
}

async function main() {
  const dir = "/Users/rakesh/Downloads/meme";
  const entries = await readdir(dir);
  const images = entries
    .filter((f) => IMAGE_EXTENSIONS.has(extname(f).toLowerCase()))
    .sort();

  console.log(`Found ${images.length} images to analyze.\n`);

  const renameLog: { old: string; new: string }[] = [];
  const usedNames = new Set<string>();

  for (let i = 0; i < images.length; i++) {
    const filename = images[i];
    const fullPath = join(dir, filename);
    const ext = extname(filename).toLowerCase();

    console.log(`[${i + 1}/${images.length}] ${filename}`);

    try {
      let slug = await analyzeImage(fullPath);
      if (!slug) slug = `unknown-expression-${i}`;

      let finalName = slug;
      let counter = 1;
      while (usedNames.has(finalName)) {
        finalName = `${slug}-${counter}`;
        counter++;
      }
      usedNames.add(finalName);

      const newFilename = `${finalName}${ext}`;
      const newPath = join(dir, newFilename);

      if (fullPath !== newPath) {
        await rename(fullPath, newPath);
        renameLog.push({ old: filename, new: newFilename });
        console.log(`  => RENAMED to: ${newFilename}`);
      }
    } catch (err: any) {
      console.error(`  => FAILED: ${err.message}`);
    }

    await Bun.sleep(1000);
  }

  console.log(`\n=== DONE ===`);
  console.log(`Renamed ${renameLog.length} of ${images.length} images.\n`);
  for (const entry of renameLog) {
    console.log(`  ${entry.old}  ->  ${entry.new}`);
  }

  await Bun.write(join(dir, "rename-log.json"), JSON.stringify(renameLog, null, 2));
  console.log("\nLog saved to rename-log.json");
}

main().catch(console.error);
