import { expect, test } from '@playwright/test';
import { mockApi } from './mockApi';

// Values from the Figma Make prototype (src/index.css, "SMILE Design System v1.0"), mapped to our token names.
const PROTOTYPE_TOKENS = {
  '--color-surface': '#ffffff',
  '--color-surface-subtle': '#f5f6f8',
  '--color-line': '#e2e5ea',
  '--color-line-strong': '#7a8494',
  '--color-ink': '#1c2430',
  '--color-ink-muted': '#5b6676',
  '--color-akzent': '#24477a',
  '--color-akzent-hover': '#1a3961',
  '--color-akzent-subtle': '#e9eff7',
  '--color-on-akzent': '#ffffff',
  '--color-smile-100': '#fff9db',
  '--color-smile-200': '#eed77a',
  '--color-smile-500': '#ffd43b',
  '--color-success': '#1f7a4d',
  '--color-danger': '#b42318',
  '--color-overlay': 'rgba(28, 36, 48, 0.48)',
  '--shadow-overlay': '0 16px 40px rgba(28, 36, 48, 0.14), 0 2px 8px rgba(28, 36, 48, 0.08)',
};

// Text styles of the prototype: [font-size, line-height, font-weight, letter-spacing].
const PROTOTYPE_TYPE_SCALE = {
  't-display': ['48px', '52px', '600', '-0.96px'],
  't-title': ['28px', '34px', '600', '-0.42px'],
  't-heading': ['20px', '28px', '600', '-0.2px'],
  't-bubble': ['17px', '26px', '400', 'normal'],
  't-body': ['16px', '24px', '400', 'normal'],
  't-label': ['14px', '20px', '600', 'normal'],
  't-small': ['14px', '20px', '400', 'normal'],
  't-mono': ['13px', '18px', '500', '0.26px'],
};

test.beforeEach(async ({ page }) => {
  await mockApi(page);
  await page.goto('/login');
});

test('tokens contain every color and shadow of the prototype', async ({ page }) => {
  const actual = await page.evaluate((names) => {
    const style = getComputedStyle(document.documentElement);
    return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name).trim()]));
  }, Object.keys(PROTOTYPE_TOKENS));

  expect(actual).toEqual(PROTOTYPE_TOKENS);
});

test('text styles match the type scale of the prototype', async ({ page }) => {
  const actual = await page.evaluate((classNames) => {
    return Object.fromEntries(
      classNames.map((className) => {
        const element = document.createElement('span');
        element.className = className;
        document.body.append(element);
        const style = getComputedStyle(element);
        const values = [style.fontSize, style.lineHeight, style.fontWeight, style.letterSpacing];
        element.remove();
        return [className, values];
      }),
    );
  }, Object.keys(PROTOTYPE_TYPE_SCALE));

  expect(actual).toEqual(PROTOTYPE_TYPE_SCALE);
});
