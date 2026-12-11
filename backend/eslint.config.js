import js from '@eslint/js';
import globals from 'globals';
import { defineConfig } from 'eslint/config';

export default defineConfig([
    // ==============================================
    // GLOBAL IGNORES
    // ==============================================

    {
        ignores: [
            'node_modules/**',
            'dist/**',
            'build/**',
            'coverage/**',
            'uploads/**',
            'logs/**',
            'tmp/**',
            'temp/**',
            'database/**',
            'docs/**',
            '**/*.min.js',
            '**/*.generated.js',
        ],
    },

    // ==============================================
    // BACKEND JAVASCRIPT CONFIGURATION
    // ==============================================

    {
        files: ['**/*.js', '**/*.mjs'],

        extends: [
            js.configs.recommended,
        ],

        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',

            globals: {
                ...globals.node,
            },
        },

        linterOptions: {
            reportUnusedDisableDirectives: 'error',
        },

        rules: {
            // Variables
            'no-unused-vars': [
                'error',
                {
                    vars: 'all',
                    args: 'all',
                    caughtErrors: 'all',
                    varsIgnorePattern: '^_',
                    argsIgnorePattern: '^_',
                    caughtErrorsIgnorePattern: '^_',
                    ignoreRestSiblings: true,
                },
            ],

            'no-var': 'error',
            'prefer-const': 'error',
            'no-shadow': 'error',
            'no-undef': 'error',

            // Equality and conditions
            'eqeqeq': ['error', 'always', { null: 'ignore' }],
            'no-constant-condition': [
                'error',
                {
                    checkLoops: false,
                },
            ],
            'no-unneeded-ternary': 'error',
            'no-else-return': [
                'error',
                {
                    allowElseIf: true,
                },
            ],

            // Error handling
            'no-throw-literal': 'error',
            'no-empty': [
                'error',
                {
                    allowEmptyCatch: false,
                },
            ],
            'no-unsafe-finally': 'error',
            'no-promise-executor-return': 'error',

            // Security and reliability
            'no-eval': 'error',
            'no-implied-eval': 'error',
            'no-new-func': 'error',
            'no-debugger': 'error',
            'no-proto': 'error',
            'no-extend-native': 'error',
            'no-script-url': 'error',
            'no-caller': 'error',
            'no-alert': 'error',

            // Objects and arrays
            'no-dupe-keys': 'error',
            'no-sparse-arrays': 'error',
            'no-array-constructor': 'error',
            'object-shorthand': ['error', 'always'],
            'prefer-object-spread': 'error',

            // Functions
            'no-duplicate-imports': 'error',
            'no-useless-constructor': 'error',
            'no-useless-return': 'error',
            'prefer-arrow-callback': 'error',

            // Code formatting
            'semi': ['error', 'always'],
            'quotes': [
                'error',
                'single',
                {
                    avoidEscape: true,
                },
            ],
            'indent': [
                'error',
                4,
                {
                    SwitchCase: 1,
                },
            ],
            'comma-dangle': ['error', 'always-multiline'],
            'comma-spacing': [
                'error',
                {
                    before: false,
                    after: true,
                },
            ],
            'keyword-spacing': 'error',
            'space-before-blocks': 'error',
            'space-infix-ops': 'error',
            'eol-last': ['error', 'always'],
            'no-trailing-spaces': 'error',
            'no-multiple-empty-lines': [
                'error',
                {
                    max: 2,
                    maxEOF: 0,
                    maxBOF: 0,
                },
            ],

            // Backend logging
            'no-console': 'off',
        },
    },

    // ==============================================
    // TEST FILE CONFIGURATION
    // ==============================================

    {
        files: [
            'tests/**/*.js',
            '**/*.test.js',
            '**/*.spec.js',
        ],

        rules: {
            'no-console': 'off',
            'no-shadow': 'off',
        },
    },
]);
