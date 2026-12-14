import { defineConfig } from '@playwright/test'

export default defineConfig({
  testMatch:'**/*.pw.ts', testDir:'e2e',
  use:{ baseURL:'http://127.0.0.1:4173', viewport:{width:1080,height:720} },
  webServer:{ command:'npm run preview', url:'http://127.0.0.1:4173' },
})
