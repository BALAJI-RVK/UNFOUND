import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'

export default tseslint.config(
  { ignores: ['dist/**', '.cache/**', 'node_modules/**', 'Designs/**', 'prototypes/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['**/*.{ts,tsx}'], languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules } },
  { files: ['*.js'], languageOptions: { globals: globals.node } },
  { files: ['scripts/invite-student.mjs', 'scripts/cleanup-images.mjs', 'scripts/bootstrap-admin.mjs', 'supabase/tests/**/*.mjs',
    'tests/backend-services.test.mjs', 'tests/onboarding.test.mjs'], languageOptions: { globals: globals.node } },
)
