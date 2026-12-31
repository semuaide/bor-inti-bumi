import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";

const errors = [];
const warns = [];
const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === "dist") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
};

if (!existsSync("dist/index.html")) {
  console.error("dist belum ada. Jalankan npm run build.");
  process.exit(1);
}

for (const file of ["public/robots.txt", "dist/robots.txt"]) {
  if (!existsSync(file)) errors.push(file + " tidak ada");
  else {
    const text = readFileSync(file, "utf8");
    if (!/User-agent:\s*\*/i.test(text) || !/Disallow:\s*\/\s*$/im.test(text)) errors.push(file + " isinya salah");
  }
}

for (const file of ["index.html", "public/404.html", "dist/index.html", "dist/404.html"]) {
  if (!existsSync(file)) {
    errors.push(file + " tidak ada");
    continue;
  }
  const text = readFileSync(file, "utf8");
  if (!/<meta\s+name="robots"\s+content="noindex,\s*nofollow"\s*\/?>/i.test(text)) errors.push(file + " tanpa meta noindex, nofollow");
}

const levels = JSON.parse(readFileSync("src/data/levels.json", "utf8")).levels;
if (levels.length !== 5) errors.push("Harus ada 5 level, ada " + levels.length);

const books = JSON.parse(readFileSync("src/data/books.json", "utf8"));
const bannedTitles = ["Mindset", "Essentialism", "Principles", "Start with Why"];
for (const book of books) {
  if (bannedTitles.includes(book.title)) errors.push("Buku terlarang: " + book.title);
  if (!book.cover || !existsSync(join("public", book.cover))) errors.push("Sampul hilang: " + book.id);
  if (!existsSync(join("dist", book.cover))) errors.push("Sampul tidak ikut build: " + book.cover);
}

const src = walk("src").concat(walk("public"), ["index.html"]);
for (const file of src) {
  if ([".jpg", ".jpeg", ".png", ".webp"].includes(extname(file).toLowerCase())) continue;
  const text = readFileSync(file, "utf8");
  if (text.includes("localStorage.clear")) errors.push(file + " memanggil localStorage.clear");
}

if (!readFileSync("src/main.ts", "utf8").includes("Kembali ke Portal")) errors.push("Tombol Kembali ke Portal tidak ada");
if (!readFileSync("src/main.ts", "utf8").includes("https://semuaide.github.io/")) errors.push("Tombol portal tidak mengarah ke Semuaide");
if (!readFileSync("src/core/save.ts", "utf8").includes("semuaide_bor_inti_bumi_v1")) errors.push("Kunci simpanan salah");
if (!readFileSync("src/core/save.ts", "utf8").includes("portalBookIds")) errors.push("Bidang portalBookIds tidak ada");
if (!existsSync(".github/workflows/deploy-pages.yml")) errors.push("Workflow GitHub Pages tidak ada");
if (!readFileSync("vite.config.ts", "utf8").includes('base: "./"')) errors.push("Vite base harus ./");

warns.push("Paket rilis siap diunggah ke repo publik.");
warns.forEach((w) => console.log("CATATAN: " + w));
errors.forEach((e) => console.error("GAGAL: " + e));
console.log(errors.length ? "Pemeriksaan gagal." : "Pemeriksaan lolos.");
process.exit(errors.length ? 1 : 0);
