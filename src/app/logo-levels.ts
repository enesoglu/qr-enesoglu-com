import { useEffect, useState } from 'react';
import type { LevelStates } from '../core/export/logo-levels';
import type { QrDesign } from '../core/types';
import { encodedData, useAppStore } from './store';

interface Checked {
  data: string;
  design: QrDesign;
  states: LevelStates;
}

interface Run {
  data: string;
  design: QrDesign;
  result: Promise<LevelStates | null>;
}

/** The newest check, shared by the settings and the download area. */
let running: Run | null = null;
let newest = 0;

function check(data: string, design: QrDesign): Run['result'] {
  if (running?.data === data && running.design === design)
    return running.result;
  const turn = ++newest;
  const result = Promise.all([
    import('../core/export/logo-levels'),
    import('../core/export/scan'),
  ]).then(([{ checkLogoLevels }, { decodeSvg }]) =>
    checkLogoLevels(data, design, decodeSvg, () => turn === newest),
  );
  running = { data, design, result };
  return result;
}

/**
 * Which error correction levels still read with the logo. Null without a logo
 * and while the check runs, so nothing is switched off on a guess.
 */
export function useLogoLevels(): LevelStates | null {
  const { payloads, activeKind, design } = useAppStore();
  const { data } = encodedData({ payloads, activeKind });
  const [checked, setChecked] = useState<Checked | null>(null);
  useEffect(() => {
    if (!data || !design.logo) return;
    let current = true;
    const timer = setTimeout(() => {
      check(data, design)
        .then((states) => {
          if (current && states) setChecked({ data, design, states });
        })
        // Without an answer every level stays available; the scan status
        // reports the problem itself.
        .catch(() => {});
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [data, design]);
  return checked && checked.data === data && checked.design === design
    ? checked.states
    : null;
}
