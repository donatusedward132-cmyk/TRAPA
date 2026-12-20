import { cp, mkdir, rm } from "node:fs/promises";

const rootFiles = [
  "index.html",
  "store-builder.html",
  "manifest.webmanifest",
  "icon.svg",
  "sw.js"
];

await rm("www", { recursive: true, force: true });
await mkdir("www", { recursive: true });

for (const file of rootFiles) {
  await cp(file, `www/${file}`);
}

console.log("Copied TRAPA web app and Storefront Studio into www/ for the Android build.");
