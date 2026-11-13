import 'i18next';

import type bg from './locales/bg.json';
import type { workspaceBg } from '../workspace/texts';

// Makes t() keys type-checked against the Bulgarian translations.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: {
      translation: typeof bg;
      workspace: typeof workspaceBg;
    };
  }
}
