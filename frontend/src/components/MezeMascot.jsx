/**
 * Meze Mascot: Matte charcoal (#242424 / #30302E) & aged brass (#B69A70) robot
 * with Ohrid filigree loop crown and subtle Vezilka geometric stitch detailing.
 * States: 'waving' | 'win' (Green Win) | 'fail' (Red Fail)
 */
export default function MezeMascot({ state = 'waving', size = 56 }) {
  const isWin = state === 'win';
  const isFail = state === 'fail';

  const statusGlow = isWin ? '#4ADE80' : isFail ? '#F87171' : '#B69A70';
  const visorBorder = isWin ? '#4ADE80' : isFail ? '#F87171' : '#B69A70';
  const mouthPath = isWin
    ? 'M25 38 Q32 43 39 38'
    : isFail
    ? 'M26 41 Q32 36 38 41'
    : 'M26 39 L38 39';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={`Meze (${state})`}
      className="shrink-0"
    >
      {/* Ohrid filigree loop crown */}
      <path
        d="M23 15 C23 8.5, 29.5 8.5, 32 13.5 C34.5 8.5, 41 8.5, 41 15"
        stroke="#B69A70"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M28 11.5 C29.5 6.5, 34.5 6.5, 36 11.5"
        stroke="#B69A70"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="32" cy="7.5" r="2.1" fill={statusGlow} />

      {/* Left ear / brass bolt */}
      <rect x="10" y="26" width="4" height="10" rx="2" fill="#30302E" stroke="#B69A70" strokeWidth="1.3" />

      {/* Matte charcoal head */}
      <rect
        x="14"
        y="15"
        width="36"
        height="32"
        rx="10"
        fill="#242424"
        stroke={visorBorder}
        strokeWidth="2"
      />

      {/* Subtle Vezilka geometric stitch detailing along forehead & cheeks */}
      <path
        d="M18.5 20.5 L21.5 18 L24.5 20.5 M39.5 20.5 L42.5 18 L45.5 20.5"
        stroke="#8B5E3C"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M28.5 19.5 L32 17.5 L35.5 19.5"
        stroke="#B69A70"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Eyes */}
      <circle cx="25" cy="29.5" r="3" fill={statusGlow} />
      <circle cx="39" cy="29.5" r="3" fill={statusGlow} />

      {/* Mouth */}
      <path
        d={mouthPath}
        stroke={statusGlow}
        strokeWidth="2.1"
        strokeLinecap="round"
      />

      {/* Brass waving / status arm */}
      <path
        d={state === 'waving' ? 'M50 32 L58 21.5' : 'M50 33 L56.5 38'}
        stroke="#B69A70"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle
        cx={state === 'waving' ? 58 : 56.5}
        cy={state === 'waving' ? 21 : 38}
        r="2.3"
        fill={isWin ? '#4ADE80' : isFail ? '#F87171' : '#B69A70'}
      />

      {/* Charcoal & brass neck/base */}
      <rect
        x="22"
        y="49"
        width="20"
        height="5.5"
        rx="2.75"
        fill="#30302E"
        stroke="#B69A70"
        strokeWidth="1.4"
      />
      <path d="M27 51.75 H37" stroke="#8B5E3C" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
