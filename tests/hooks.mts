// Lets plain Node load the app's modules: resolves imports the way the bundler does,
// and replaces the modules that only work inside a Next.js request by next-stubs.ts.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);
const stubs = new URL("next-stubs.ts", import.meta.url).href;
const stubbed = [
  "next/cache",
  "next/headers",
  "next/navigation",
  "next/server",
  "next-intl/server",
  new URL("lib/auth", src).href,
];

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.includes("/node_modules/")) return nextResolve(specifier, context);
    if (specifier.startsWith("@/")) specifier = new URL(specifier.slice(2), src).href;
    else if (specifier.startsWith(".")) specifier = new URL(specifier, context.parentURL).href;
    if (stubbed.includes(specifier)) return nextResolve(stubs, context);
    if (specifier.startsWith("file:")) {
      const file = [specifier + ".ts", specifier.replace(/\/?$/, "/index.ts")].find((url) => existsSync(new URL(url)));
      return nextResolve(file ?? specifier, context);
    }
    return nextResolve(specifier, context);
  },
});
