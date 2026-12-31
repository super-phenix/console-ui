// environment.js — used by `make dev` only (see dev/README.md). Never shipped: the default
// build ignores public/mock/**.
window.$environment = {
  production: false,
  appName: 'Superphenix Console (mock)',
  apiUrl: 'localhost:8080',
  authUrl: 'http://localhost:8080/kratos',
  ssl: false,
  sessionAutoRenew: 10,
  supportEmail: 'contact@superphenix.net',
  helpLinks: [
    { icon: 'live_help', text: 'Support', url: 'https://github.com/super-phenix/superphenix/issues' },
    { icon: 'docs', text: 'Documentation', url: 'https://docs.superphenix.net' },
    { icon: 'commit', text: 'Changelog', url: '' },
  ],
  announcement: { text: 'Mock mode: all data is fake and lives in memory.', severity: 'info' },
};
