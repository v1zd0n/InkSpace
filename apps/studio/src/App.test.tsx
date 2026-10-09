import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { App } from './App';

describe('App', () => {
  it('renders the main heading', () => {
    expect(renderToStaticMarkup(<App />)).toContain('<h1>Sketch Site Builder</h1>');
  });
});
