#!/usr/bin/env node
// CLI update aman:  node tools/update.mjs <check|plan|apply|rollback|backup|backups> [opsi]
//   --source=github:owner/repo | URL manifest | path   (default: update.source di config.json)
//   --yes        wajib untuk `apply` dan `rollback` (konfirmasi)      --install  jalankan npm install bila dependency berubah
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkUpdate, runUpdate, rollback, createBackup, listBackups, changelogSince, readVersion } from "../updater.js";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2), cmd = args[0] || "check";
const flag = (n) => args.includes(`--${n}`), opt = (n) => (args.find((a) => a.startsWith(`--${n}=`)) || "").split("=").slice(1).join("=");
let cfgUpdate = {}; try { cfgUpdate = JSON.parse(fs.readFileSync(path.join(appDir, "config.json"), "utf8")).update || {}; } catch {}
const source = opt("source") || cfgUpdate.source, keep = cfgUpdate.backupKeep || 5;
const out = (s) => console.log(s);

try {
  if (cmd === "check") {
    const i = await checkUpdate({ source, appDir });
    out(`Versi terpasang : ${i.current}\nVersi terbaru   : ${i.version}${i.newer ? "  (ADA UPDATE)" : "  (sudah terbaru)"}`);
    if (i.newer) out("\nPerubahan:\n" + changelogSince(i.changelog, i.current, 1500));
  } else if (cmd === "plan" || cmd === "apply") {
    if (cmd === "apply" && !flag("yes")) { out("Tambahkan --yes untuk benar-benar menerapkan (jalankan `plan` dulu untuk melihat perubahan)."); process.exit(2); }
    const r = await runUpdate({ source, appDir, dryRun: cmd === "plan", installDeps: flag("install"), keep });
    if (r.status === "up-to-date") out(`Sudah terbaru (${r.current}).`);
    else {
      const p = r.plan; out(`${p.from} -> ${p.to}\n  baru   : ${p.added.length}\n  berubah: ${p.modified.length}\n  sama   : ${p.unchanged}\n  dependency berubah: ${p.depsChanged ? "YA (jalankan npm install)" : "tidak"}`);
      for (const f of [...p.added.map((x) => "+ " + x), ...p.modified.map((x) => "~ " + x)].slice(0, 40)) out("   " + f);
      if (p.notInRelease.length) out(`  (ada ${p.notInRelease.length} berkas lokal yang tidak ada di rilis baru; TIDAK dihapus)`);
      out("  config.json, session/, data/, pengguna/, models/, logs/ tidak disentuh.");
      if (r.status === "planned") { out("\nIni hanya rencana. Terapkan dengan:  node tools/update.mjs apply --yes"); fs.rmSync(r.pkg.tmp, { recursive: true, force: true }); }
      if (r.status === "applied") out(`\nUpdate diterapkan. Backup: backups/${path.basename(r.backup.code)}\nRestart bot agar berlaku:  sudo systemctl restart wa-ai-bot${r.needsInstall ? "\nDependency berubah: jalankan dulu  npm install --legacy-peer-deps" : ""}`);
      if (r.status === "failed-rolled-back") { out(`\nGAGAL (${r.code}): ${r.error}\nRollback otomatis sudah dilakukan; versi lama dipulihkan.`); process.exitCode = 1; }
    }
  } else if (cmd === "rollback") {
    if (!flag("yes")) { out(`Backup tersedia:\n${listBackups(appDir).map((b) => "  " + b).join("\n") || "  (kosong)"}\nTambahkan --yes untuk rollback ke yang terbaru (atau beri path: node tools/update.mjs rollback backups/code-....tgz --yes).`); process.exit(2); }
    const f = args.slice(1).find((a) => !a.startsWith("--"));
    const r = rollback(appDir, f); out(`Rollback dari ${r.restoredFrom}; versi sekarang ${readVersion(appDir)}. Restart bot agar berlaku.`);
  } else if (cmd === "backup") { const b = createBackup(appDir, "manual", keep); out(`Backup dibuat:\n  ${b.code}\n  ${b.data}`); }
  else if (cmd === "backups") out(listBackups(appDir).join("\n") || "(belum ada backup)");
  else { out("Perintah: check | plan | apply --yes | rollback [--yes] | backup | backups"); process.exit(2); }
} catch (e) { console.error(`[${e.code || "ERROR"}] ${e.message}`); process.exit(1); }
