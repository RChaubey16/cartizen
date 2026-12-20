import base from '@cartizen/config/eslint';
import next from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  { ignores: ['next-env.d.ts'] },
  ...base,
  next.configs['core-web-vitals'],
  reactHooks.configs.flat['recommended-latest'],
];
