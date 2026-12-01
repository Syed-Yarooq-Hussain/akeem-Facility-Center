import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { publicApiConfig } from './shared/public-api-config.js';
export default defineConfig(({ command, mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  if (command === 'build' && (env.VITE_API_URL || env.VITE_WEBSITE_SLUG)) publicApiConfig(env, true);
  else if (command === 'build') console.warn('Public jobs/contact integration is disabled: configure VITE_API_URL and VITE_WEBSITE_SLUG before deployment.');
  return { plugins: [react()], server: { proxy: { '/api': 'http://127.0.0.1:3001' } } };
});
