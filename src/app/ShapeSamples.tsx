import type { ReactNode } from 'react';
import {
  bodyModule,
  cornerDotPath,
  cornerFramePath,
} from '../core/render/shapes';
import type {
  BodyShape,
  CornerDotShape,
  CornerFrameShape,
} from '../core/types';

/** The four sample rows the approved drawings show for a body shape. */
const fragment = ['1101', '0110', '1110', '1001'];

function dark(x: number, y: number): boolean {
  return y >= 0 && y < fragment.length && fragment[y][x] === '1';
}

/** Core draws interlocking diamonds; the sample leaves a small gap instead. */
function diamondModule(x: number, y: number): string {
  return `M${x + 0.5} ${y + 0.1}L${x + 0.9} ${y + 0.5}L${x + 0.5} ${y + 0.9}L${x + 0.1} ${y + 0.5}Z`;
}

export function bodySamplePath(shape: BodyShape): string {
  let path = '';
  fragment.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell !== '1') return;
      path +=
        shape === 'diamond'
          ? diamondModule(x, y)
          : bodyModule(shape, x, y, [
              dark(x, y - 1),
              dark(x + 1, y),
              dark(x, y + 1),
              dark(x - 1, y),
            ]);
    });
  });
  return path;
}

export function frameSamplePath(shape: CornerFrameShape): string {
  return cornerFramePath(shape, 1, 1);
}

export function dotSamplePath(shape: CornerDotShape): string {
  return cornerDotPath(shape, 3, 3);
}

function Sample({
  viewBox,
  children,
}: {
  viewBox: string;
  children: ReactNode;
}) {
  return (
    <svg
      className="shape-sample"
      viewBox={viewBox}
      width="36"
      height="36"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function BodySample({ shape }: { shape: BodyShape }) {
  return (
    <Sample viewBox="0 0 4 4">
      <path className="shape-sample--ink" d={bodySamplePath(shape)} />
    </Sample>
  );
}

export function FrameSample({ shape }: { shape: CornerFrameShape }) {
  return (
    <Sample viewBox="0 0 9 9">
      <path
        className="shape-sample--ink"
        fillRule="evenodd"
        d={frameSamplePath(shape)}
      />
    </Sample>
  );
}

export function DotSample({ shape }: { shape: CornerDotShape }) {
  return (
    <Sample viewBox="0 0 9 9">
      <path
        className="shape-sample--line"
        fillRule="evenodd"
        d={frameSamplePath('square')}
      />
      <path className="shape-sample--ink" d={dotSamplePath(shape)} />
    </Sample>
  );
}
