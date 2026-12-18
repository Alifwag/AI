// Membuat docs/COMMANDS.md dari data NYATA bot (menu, daftar command, alias) hasil `bash tools/audit/run.sh dump`.
import fs from "node:fs";
import path from "node:path";
const src = process.argv[2] || "/tmp/nova-cmds.json";
const d = JSON.parse(fs.readFileSync(src, "utf8"));
const P = d.prefix || ".";
const strip = (s) => String(s).replace(/\*/g, "").replace(/_/g, "").trimEnd();
const cmds = [...d.commands].sort();
const aliases = Object.entries(d.aliases || {}).sort(([a], [b]) => a.localeCompare(b));
const out = `# Daftar perintah

> Dibuat otomatis dari kode (\`npm run docs:commands\`) — menu di bawah adalah teks yang sama dengan \`${P}menu\`. Awalan perintah: \`${P}\`.
> Total **${cmds.length}** perintah terdaftar dan **${aliases.length}** alias.

## Menu pengguna

\`\`\`text
${strip(d.help)}
\`\`\`

## Menu owner

\`\`\`text
${strip(d.ownerHelp)}
\`\`\`

## Perintah baru di rilis 2.0

| Perintah | Siapa | Fungsi |
|---|---|---|
| \`${P}aistatus\` | owner | ringkasan status AI: Ollama, model aktif, antrean, RAM/CPU, waktu respons, pergantian model |
| \`${P}update\` | owner | \`cek\` · \`rencana\` · \`ya <kode>\` · \`backup\` · \`rollback\` · \`restart\` — update aman dengan konfirmasi ([tutorial](tutorial/16-update-project.md)) |
| \`${P}reset\` | semua | menghapus ingatan percakapan **dan membatalkan** permintaan AI yang sedang berjalan/menunggu |

## Alias

${aliases.length ? "| Alias | Menjadi |\n|---|---|\n" + aliases.map(([a, b]) => `| \`${P}${a}\` | \`${P}${b}\` |`).join("\n") : "_Tidak ada alias terdaftar._"}

## Semua nama perintah terdaftar

${cmds.map((c) => `\`${c}\``).join(" · ")}

> Perintah khusus owner tidak dibalas apa pun untuk non-owner (disengaja); kejadiannya tercatat di log sebagai \`OWNER_ONLY_DENIED\`.
`;
fs.writeFileSync(path.resolve(import.meta.dirname, "../../docs/COMMANDS.md"), out);
console.log("docs/COMMANDS.md:", cmds.length, "perintah,", aliases.length, "alias");
