import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  BodySample,
  DotSample,
  FrameSample,
  bodySamplePath,
  dotSamplePath,
  frameSamplePath,
} from './ShapeSamples';

const darkCells = ['1101', '0110', '1110', '1001']
  .flatMap((row) => [...row])
  .filter((cell) => cell === '1').length;

it('draws the 4 by 4 fragment with one path per dark module', () => {
  expect(darkCells).toBe(10);
  for (const shape of [
    'square',
    'rounded',
    'dot',
    'diamond',
    'fluid',
  ] as const) {
    const path = bodySamplePath(shape);
    // Every module path starts with M; nothing is merged or dropped.
    expect(path.match(/M/g)).toHaveLength(darkCells);
    expect(path).not.toContain('NaN');
  }
});

it('keeps small gaps between rounded, dot and diamond modules', () => {
  // A full-width module spans one unit; a gapped module stays inside its cell.
  expect(bodySamplePath('square')).toContain('h1');
  expect(bodySamplePath('rounded')).not.toContain('h1');
  expect(bodySamplePath('dot')).not.toContain('h1');
  expect(bodySamplePath('diamond')).not.toContain('h1');
});

it('renders one 36 px sample per tile with theme-aware fills', () => {
  const body = renderToStaticMarkup(<BodySample shape="fluid" />);
  expect(body).toContain('viewBox="0 0 4 4"');
  expect(body).toContain('width="36"');
  expect(body).toContain('aria-hidden="true"');

  const frame = renderToStaticMarkup(<FrameSample shape="circle" />);
  expect(frame).toContain('fill-rule="evenodd"');
  expect(frame).toContain(frameSamplePath('circle'));

  const dot = renderToStaticMarkup(<DotSample shape="diamond" />);
  expect(dot).toContain('shape-sample--line');
  expect(dot).toContain(dotSamplePath('diamond'));
  // The dot sits inside a light grey square frame for context.
  expect(dot.indexOf('shape-sample--line')).toBeLessThan(
    dot.indexOf('shape-sample--ink'),
  );
});

it('mirrors the core corner geometry so samples match real codes', () => {
  expect(frameSamplePath('square')).toContain('M1 1h7');
  expect(dotSamplePath('square')).toContain('M3 3h3');
});
