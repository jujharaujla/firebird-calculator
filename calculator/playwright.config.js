import { defineConfig } from '@playwright/test';

const remote = process.env.FIREBIRD_TEST_URL;
const port = Number(process.env.FIREBIRD_TEST_PORT || 8876);
const baseURL = remote || 'http://127.0.0.1:'+port+'/';

export default defineConfig({
  testDir: './tests',testMatch:'**/*.spec.js',
  timeout: 45000,expect:{timeout:8500},workers:2,
  use:{baseURL,actionTimeout:10000,viewport:{width:1366,height:850},screenshot:'only-on-failure'},
  reporter:'list',
  projects:[
    {name:'chromium',use:{browserName:'chromium',channel:process.env.PW_CHANNEL || undefined}},
    {name:'firefox',use:{browserName:'firefox'}},
    // Linux WebKit uses software rendering on the hosted runner. Long
    // keypad sequences need time for all clicks, even when each one is fast.
    {name:'webkit',timeout:process.platform==='linux'?120000:45000,use:{browserName:'webkit'}},
  ],
  webServer:remote ? undefined : {
    command:'node server.mjs --dist',url:baseURL,
    env:{FIREBIRD_PORT:String(port)},reuseExistingServer:false,
  },
});
