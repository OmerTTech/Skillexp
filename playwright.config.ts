import { defineConfig, devices } from '@playwright/test';
// The tests use the built app, and a stand-in for the AI service: no key and no internet needed.
export default defineConfig({
  testDir: 'e2e', timeout: 60_000, expect: { timeout: 10_000 }, workers: 2, fullyParallel: true, reporter: 'list',
  use: { baseURL: 'http://localhost:4871', locale: 'en-US' },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 820 } } }, { name: 'phone', use: devices['Pixel 7'], grep: /@phone/ },
    { name: 'iphone', use: devices['iPhone 15'], grep: /@phone/ }, { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1360, height: 820 } }, grepInvert: /without the server/ }],
  webServer: [
    { command: 'node e2e/fake-ai.ts', port: 4873 },
    { command: 'node scripts/build-hosted.ts && node e2e/site.ts', url: 'http://127.0.0.1:4875/', env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_KEY: '', VITE_TURNSTILE_KEY: '' } },
    { command: 'node e2e/fake-supabase.ts', url: 'http://127.0.0.1:4876/auth/v1/settings' },
    { command: 'node scripts/build-hosted.ts dist-login && node e2e/site.ts dist-login 4877', url: 'http://127.0.0.1:4877/', env: { VITE_SUPABASE_URL: 'http://127.0.0.1:4876', VITE_SUPABASE_KEY: 'sb_publishable_test', VITE_TURNSTILE_KEY: '1x00000000000000000000AA', OPENAI_COMPAT_URL: 'http://127.0.0.1:4873/v1', OPENAI_COMPAT_MODEL: 'fake', OPENAI_COMPAT_KEY: 'test' } },
    { command: 'node server/index.ts', port: 4871, env: { PORT: '4871', SKILLEXP_NO_ENV: '1', OPENAI_COMPAT_URL: 'http://127.0.0.1:4873/v1', OPENAI_COMPAT_MODEL: 'fake', OPENAI_COMPAT_KEY: 'test' } },
    { command: 'node server/index.ts', port: 4872, env: { PORT: '4872', SKILLEXP_NO_ENV: '1', OPENAI_COMPAT_URL: '', OPENAI_COMPAT_MODEL: '' } },
  ],
});
