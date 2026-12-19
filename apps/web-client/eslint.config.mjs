import js from '@eslint/js';
import pluginVue from 'eslint-plugin-vue';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'node_modules/**',
      'src/services/api/*.gen.ts'
    ]
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
        sourceType: 'module'
      }
    },
    rules: {
      'no-undef': 'off',
      'no-useless-assignment': 'off'
    }
  },
  {
    files: ['*.mjs', '*.ts', 'scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        ...globals.node
      }
    }
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-namespace': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
      'vue/multi-word-component-names': 'off',
      'vue/no-reserved-component-names': 'off',
      'vue/html-quotes': ['error', 'single', { avoidEscape: true }],
      'vue/max-attributes-per-line': ['warn', { singleline: { max: 3 } }],
      'vue/html-closing-bracket-newline': 'off',
      'vue/no-mutating-props': 'warn',
      'vue/require-valid-default-prop': 'warn',
      'vue/no-useless-template-attributes': 'warn',
      'vue/no-v-html': 'warn',
      'no-debugger': process.env.NODE_ENV === 'production' ? 'error' : 'off',
      eqeqeq: 'warn'
    }
  }
);
