import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: false,
      // The setup branch has no tests yet
      passWithNoTests: true,
      // fetch in Node needs a full address; the fake API (MSW) answers it
      env: { VITE_API_URL: 'http://localhost:3000' },
    },
  }),
)
