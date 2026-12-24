import { WarningIcon } from '../components/Icons';
import { strongestWorkingLevel } from '../core/export/logo-levels';
import { useLogoLevels } from './logo-levels';
import { useAppStore } from './store';

/** Says beside the download why the logo makes the code unreadable, and fixes it. */
export function LogoAdvice() {
  const { design, setDesign } = useAppStore();
  const levels = useLogoLevels();
  if (levels?.[design.errorCorrection] !== 'logo') return null;
  const level = strongestWorkingLevel(levels);
  return (
    <div className="logo-advice" role="status">
      <p className="field-error">
        <WarningIcon />
        <span>
          {`The logo covers too much of this code: our test could not read it at level ${design.errorCorrection}. `}
          {level
            ? `Level ${level} works with this logo.`
            : 'No level works with this logo. Make the logo smaller or lower its padding.'}
        </span>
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
