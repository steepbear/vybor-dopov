const {defineConfig}=require('@playwright/test');
module.exports=defineConfig({
 testDir:'./tests/acceptance',
 use:{browserName:'chromium',viewport:{width:1280,height:900}},
 reporter:'list', timeout:15000,
 webServer:{command:'python3 -m http.server 8765 --bind 127.0.0.1',url:'http://127.0.0.1:8765',reuseExistingServer:false}
});
