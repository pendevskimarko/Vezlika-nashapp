import MezeMascot from './MezeMascot.jsx';

export default function MezeStage({ state = 'waving', bubbleText, eyebrow }) {
  return (
    <div className="relative flex flex-col items-center justify-center py-4 px-2 select-none">
      {/* Subtle warm radial brass spotlight */}
      <div className="sredi-meze-aura pointer-events-none absolute inset-0 rounded-2xl" />

      {/* Speech bubble */}
      {bubbleText && (
        <div
          className="relative z-10 mb-3 max-w-[260px] rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed shadow-lg"
          style={{
            backgroundColor: 'var(--surface-2)',
            border: '1px solid color-mix(in srgb, var(--brass) 55%, var(--border))',
            color: 'var(--text)'
          }}
        >
          {eyebrow && (
            <span
              className="block text-[10px] font-semibold uppercase tracking-[0.14em] mb-1"
              style={{ color: 'var(--brass)' }}
            >
              {eyebrow}
            </span>
          )}
          <p>{bubbleText}</p>
          <span
            aria-hidden="true"
            className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-3 w-3 rotate-45"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderRight: '1px solid color-mix(in srgb, var(--brass) 55%, var(--border))',
              borderBottom: '1px solid color-mix(in srgb, var(--brass) 55%, var(--border))'
            }}
          />
        </div>
      )}

      <div className="relative z-10 sredi-meze-float">
        <MezeMascot state={state} size={190} />
      </div>
    </div>
  );
}
