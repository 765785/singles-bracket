import { defineConfig, loadEnv } from 'vite'
import { demoApi } from './scripts/demo-api.mjs'

export default defineConfig(({mode}) => ({
  base: './',
  plugins: [{ name: 'local-bracket', apply: 'serve', configureServer(server) {
    server.middlewares.use('/demo-api', demoApi(loadEnv(mode, process.cwd(), 'DEMO_')))
  } }],
}))
