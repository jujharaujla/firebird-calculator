import {defineConfig} from '@playwright/test';
import base from './playwright.config.js';

export default defineConfig({
  ...base,
  testMatch:'**/swarm.run.js',
  workers:1,
  retries:0,
  timeout:50000,
  expect:{timeout:5000},
  use:{...base.use,actionTimeout:6500},
  outputDir:'test-results/swarm',
});
