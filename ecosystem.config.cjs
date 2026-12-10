// PM2: pm2 start ecosystem.config.cjs && pm2 save && pm2 startup
module.exports = {
  apps: [{
    name: "wa-ai-bot",
    script: "index.js",
    cwd: __dirname,
    autorestart: true,
    max_restarts: 50,
    min_uptime: "30s",
    restart_delay: 5000,
    exp_backoff_restart_delay: 200,
    kill_timeout: 20000,
    // Hanya memantau proses bot (bukan Ollama / proses anak sandbox). Ollama berjalan sebagai service terpisah.
    max_memory_restart: "1800M",
  }],
};
