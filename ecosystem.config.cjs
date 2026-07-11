module.exports = {
  apps: [
    {
      name: 'talkienest',
      script: 'dist/server.cjs',
      instances: 1,
      exec_mode: 'fork',
      env_production: {
        NODE_ENV: 'production',
      },
      max_memory_restart: '512M',
      listen_timeout: 10000,
      kill_timeout: 5000,
    },
  ],
};
