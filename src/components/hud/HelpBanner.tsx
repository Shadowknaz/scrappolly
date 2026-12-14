import { Fragment, useEffect, useState } from 'react';
import { CONTROL_HINTS } from '../../domain/config';

export function HelpBanner() {
  const [visible, setVisible] = useState(true);
  const [forceMobileShow, setForceMobileShow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 10000);
    return () => window.clearTimeout(timer);
  }, []);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.blur();
    setVisible((prev) => {
      const next = !prev;
      if (next) setForceMobileShow(true);
      return next;
    });
  };

  return (
    <div className="flex items-center gap-1.5 pointer-events-auto">
      <div
        data-testid="help-banner"
        className={`clay-surface rounded-2xl px-3 py-1.5 text-xs font-bold text-stone-700 items-center gap-2 flex-wrap transition-opacity duration-300 ${
          forceMobileShow ? 'flex' : 'hidden md:flex'
        } ${visible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      >
        {CONTROL_HINTS.map((hint, idx) => (
          <Fragment key={hint}>
            {idx > 0 && (
              <span aria-hidden="true" className="opacity-40">
                ·
              </span>
            )}
            <span className="whitespace-nowrap">{hint}</span>
          </Fragment>
        ))}
      </div>

      <button
        type="button"
        onClick={handleToggle}
        aria-label="Справка по управлению"
        aria-expanded={visible}
        title="Подсказка управления"
        className="clay-btn w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 cursor-pointer"
      >
        ?
      </button>
    </div>
  );
}
