import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'cropmind-ai/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
