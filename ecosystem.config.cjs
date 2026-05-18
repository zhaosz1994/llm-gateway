module.exports = {
  apps: [{
    name: 'llm-gateway',
    script: 'app.js',
    node_args: '--max-old-space-size=512',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    max_restarts: 10,
    restart_delay: 5000,
    watch: false,
    env: {
      NODE_ENV: 'production',
      PORT: 3200
    }
  }]
};
