import {defineConfig} from '@playwright/test';
const port=Number(process.env.FIREBIRD_TEST_PORT||8794);
const baseURL=process.env.FIREBIRD_URL||'http://127.0.0.1:'+port+'/firebird-calculator/';
export default defineConfig({
  testDir:'./tests',testMatch:'**/*.spec.js',timeout:35000,expect:{timeout:10000},workers:1,
  use:{baseURL,viewport:{width:1440,height:900},screenshot:'only-on-failure'},
  projects:['chromium','firefox','webkit'].map(browserName=>({
    name:browserName,use:{browserName,...(browserName==='chromium'&&process.env.PW_CHANNEL?{channel:process.env.PW_CHANNEL}:{})},
  })),
  webServer:process.env.FIREBIRD_URL?undefined:{
    command:'node scripts/serve.mjs --dist',url:baseURL,env:{FIREBIRD_PORT:String(port)},reuseExistingServer:false,
  },
});
