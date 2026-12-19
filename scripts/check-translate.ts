// Run `npm run check-translate` to confirm the configured provider really works.
import { config } from "../server/config.ts";
import { createProvider } from "../server/translate.ts";

const provider = createProvider();
if (!provider) {
  console.log(`Translation is OFF. TRANSLATE_PROVIDER="${config.translate.provider}". Set the provider and its key or URL in .env.`);
  process.exit(1);
}
for (const [text, target] of [["তুমি কেমন আছো?", "en"], ["How are you?", "bn"], ["Where are you from?", "zh"]]) {
  try {
    const r = await provider.translate(text, target);
    console.log(`OK   ${text}  ->  [${target}] ${r.text}`);
  } catch (e) {
    console.log(`FAIL ${text} -> ${target}: ${(e as Error).message}`);
    process.exitCode = 1;
  }
}
