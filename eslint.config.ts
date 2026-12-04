import eslint from '@eslint/js'
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript'
import { importX } from 'eslint-plugin-import-x'
import reactHooks from 'eslint-plugin-react-hooks'
import { reactRefresh } from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import { parser, configs as tseslint } from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['dist', 'node_modules', 'scripts/*', '*.d.ts']),
  {
    ignores: ['frontend/components/ui/**'],
    extends: [
      eslint.configs.recommended,
      tseslint.strictTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.recommended(),
      importX.flatConfigs.recommended,
      importX.flatConfigs.react,
      importX.flatConfigs.typescript,
      {
        languageOptions: {
          globals: {
            ...globals.browser,
            ...globals.node,
          },
          parserOptions: {
            projectService: true,
          },
        },
        rules: {
          '@typescript-eslint/restrict-template-expressions': 'off',
          '@typescript-eslint/no-confusing-void-expression': 'off',
          '@typescript-eslint/no-misused-promises': 'off',
          '@typescript-eslint/no-floating-promises': 'off',
          'import-x/no-unresolved': 'off',
          'import-x/no-named-as-default-member': 'off',
          'no-restricted-imports': 'off',
          'react-hooks/exhaustive-deps': 'off',
          '@typescript-eslint/unbound-method': 'off',
          '@typescript-eslint/no-extraneous-class': 'off',
          '@typescript-eslint/no-unused-vars': [
            'error',
            { ignoreRestSiblings: true },
          ],
        },
      },
    ],
  },
  {
    files: ['{backend,frontend,common}/**/*.{ts,tsx}'],
    plugins: { 'import-x': importX },
    languageOptions: { parser },
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({ project: './tsconfig.json' }),
      ],
    },
    rules: {
      'import-x/no-restricted-paths': [
        'error',
        {
          zones: [
            { target: 'frontend', from: 'backend' },
            { target: ['backend', 'common'], from: 'frontend' },
            {
              target: 'common',
              from: 'backend',
              except: ['./database/schema.ts'],
            },
            {
              target: 'backend/src',
              from: 'backend/database',
              except: ['./sources'],
            },
            { target: 'backend/database', from: 'backend/src' },
          ],
        },
      ],
    },
  },
  {
    files: ['{frontend,common,backend/src}/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'drizzle-orm',
                'drizzle-orm/**',
                'bun:sqlite',
                '@libsql/client',
                '@libsql/client/**',
              ],
              message: 'Put database access in backend/database/sources.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['common/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'ImportExpression[source.value=/database\\u002fschema([.](ts|js))?$/]',
          message: 'Shared models may use schema types only.',
        },
        {
          selector:
            'CallExpression[callee.name="require"] > Literal.arguments[value=/database\\u002fschema([.](ts|js))?$/]',
          message: 'Shared models may use schema types only.',
        },
      ],
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)schema(\\.(ts|js))?$',
              allowTypeImports: true,
              message: 'Shared models may use schema types only.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['./frontend/contexts/*.tsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
])
