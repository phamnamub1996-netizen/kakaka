import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'src/**/*', '*.ts', '*.tsx', '*.js', '*.jsx'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
