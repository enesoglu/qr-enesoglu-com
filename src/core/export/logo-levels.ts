import { QrDataTooLongError, renderSvg } from '../render';
import type { ErrorCorrectionLevel, QrDesign } from '../types';

/**
 * How a code with a logo reads at one error correction level:
 * `ok` reads, `logo` reads only without the logo, `too-long` has no room for
 * the content, `unknown` does not read without the logo either, so the logo is
 * not to blame and the level stays available.
 */
export type LevelState = 'ok' | 'logo' | 'too-long' | 'unknown';
export type LevelStates = Record<ErrorCorrectionLevel, LevelState>;

/** Strongest first: the order in which a level is suggested. */
export const levelsByStrength = ['H', 'Q', 'M', 'L'] as const;

export type Decode = (svg: string) => Promise<string | null>;

/** Reads the code at every level. Returns null once `isCurrent` says stop. */
export async function checkLogoLevels(
  data: string,
  design: QrDesign,
  decode: Decode,
  isCurrent: () => boolean = () => true,
): Promise<LevelStates | null> {
  const states: Partial<LevelStates> = {};
  for (const errorCorrection of levelsByStrength) {
    if (!isCurrent()) return null;
    const reads = async (logo: QrDesign['logo']) =>
      (await decode(renderSvg(data, { ...design, errorCorrection, logo }))) ===
      data;
    try {
      states[errorCorrection] = (await reads(design.logo))
        ? 'ok'
        : (await reads(null))
          ? 'logo'
          : 'unknown';
    } catch (error) {
      if (!(error instanceof QrDataTooLongError)) throw error;
      states[errorCorrection] = 'too-long';
    }
  }
  return isCurrent() ? (states as LevelStates) : null;
}

export function strongestWorkingLevel(
  states: LevelStates,
): ErrorCorrectionLevel | null {
  return levelsByStrength.find((level) => states[level] === 'ok') ?? null;
}
