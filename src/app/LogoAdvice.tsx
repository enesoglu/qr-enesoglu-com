import { WarningIcon } from '../components/Icons';
import { strongestWorkingLevel } from '../core/export/logo-levels';
import { useLogoLevels } from './logo-levels';
import { useAppStore } from './store';

/** Says beside the download why the logo makes the code unreadable, and fixes it. */
export function LogoAdvice() {
  const { design, setDesign } = useAppStore();
  const levels = useLogoLevels();
  const unreadable = levels?.[design.errorCorrection] === 'logo';
  const level = unreadable ? strongestWorkingLevel(levels) : null;
  const text = unreadable
    ? `The logo covers too much of this code: our test could not read it at level ${design.errorCorrection}. ${
        level
          ? `Level ${level} works with this logo.`
          : 'No level works with this logo. Make the logo smaller or lower its padding.'
      }`
    : '';
  return (
    <div className={unreadable ? 'logo-advice' : 'sr-only'}>
      <p className="field-error" role="status">
        {unreadable && <WarningIcon />}
        <span>{text}</span>
      </p>
      {level && (
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setDesign({ ...design, errorCorrection: level })}
        >
          Use level {level}
        </button>
      )}
    </div>
  );
}
