import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DESIGN } from '../defaults';
import type { QrDesign } from '../types';
import { checkLogoLevels, strongestWorkingLevel } from './logo-levels';
import { decodeImageData } from './scan';

const data = 'https://example.com/a/fairly/long/address?with=parameters';
const logoSrc = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="#d61f34"/></svg>')}`;

function design(size: number, padding: number): QrDesign {
  return {
    ...DEFAULT_DESIGN,
    logo: { src: logoSrc, aspectRatio: 1, size, padding, clearModules: true },
  };
}

/** The real reader on real pixels, as in the browser. */
const decode = (svg: string) => {
  const image = new Resvg(svg, {
    fitTo: { mode: 'width', value: 400 },
  }).render();
  return Promise.resolve(
    decodeImageData({
      data: new Uint8ClampedArray(image.pixels),
      width: image.width,
      height: image.height,
    }),
  );
};

describe('checkLogoLevels', () => {
  it(
    'keeps every level that still reads and names the weak ones',
    { timeout: 20_000 },
    async () => {
      const small = await checkLogoLevels(data, design(0.1, 0), decode);
      expect(small).toEqual({ L: 'ok', M: 'ok', Q: 'ok', H: 'ok' });

      const large = await checkLogoLevels(data, design(0.3, 2), decode);
      expect(large?.L).toBe('logo');
      expect(large?.H).toBe('ok');
      expect(strongestWorkingLevel(large!)).toBe('H');
    },
  );

  it('does not blame the logo when the code is unreadable without it', async () => {
    const states = await checkLogoLevels(data, design(0.1, 0), () =>
      Promise.resolve(null),
    );
    expect(states).toEqual({
      L: 'unknown',
      M: 'unknown',
      Q: 'unknown',
      H: 'unknown',
    });
    expect(strongestWorkingLevel(states!)).toBeNull();
  });

  it('reports a level without room for the content and suggests the next one', async () => {
    const long = 'a'.repeat(1500);
    const states = await checkLogoLevels(long, design(0.1, 0), () =>
      Promise.resolve(long),
    );
    expect(states).toEqual({ L: 'ok', M: 'ok', Q: 'ok', H: 'too-long' });
    expect(strongestWorkingLevel(states!)).toBe('Q');
  });

  it('stops when a newer check has started', async () => {
    let reads = 0;
    const states = await checkLogoLevels(
      data,
      design(0.1, 0),
      () => Promise.resolve((reads++, data)),
      () => reads < 1,
    );
    expect(states).toBeNull();
    expect(reads).toBe(1);
  });
});
