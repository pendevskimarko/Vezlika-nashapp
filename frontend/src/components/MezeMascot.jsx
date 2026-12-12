/**
 * Meze Mascot: Matte charcoal & aged brass (#B69A70) robot
 * with Ohrid filigree loop crown and subtle Vezilka geometric stitch detailing.
 * States: 'waving' | 'win' | 'fail'
 */
export default function MezeMascot({ state = 'waving', size = 56 }) {
  const eyeColor =
    state === 'win' ? '#4ADE80' : state === 'fail' ? '#F87171' : '#B69A70';
  const mouthPath =
    state === 'win'
      ? 'M25 38 Q32 43 39 38'
      : state === 'fail'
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
        d="M24 14 C24 8, 30 8, 32 13 C34 8, 40 8, 40 14"
        stroke="#B69A70"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="32" cy="8" r="2.2" fill="#B69A70" />

      {/* Matte charcoal head */}
      <rect
        x="14"
        y="15"
        width="36"
        height="32"
        rx="10"
        fill="#242424"
        stroke="#B69A70"
        strokeWidth="2"
      />

      {/* Vezilka geometric stitch detailing */}
      <path
        d="M19 20 L22 18 L25 20 M39 20 L42 18 L45 20"
        stroke="#8B5E3C"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Eyes */}
      <circle cx="25" cy="29" r="3" fill={eyeColor} />
      <circle cx="39" cy="29" r="3" fill={eyeColor} />

      {/* Mouth */}
      <path
        d={mouthPath}
        stroke={eyeColor}
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Waving arm */}
      <path
        d={state === 'waving' ? 'M50 32 L58 22' : 'M50 34 L56 38'}
        stroke="#B69A70"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle
        cx={state === 'waving' ? 58 : 56}
        cy={state === 'waving' ? 21 : 38}
        r="2.3"
        fill="#B69A70"
      />

      {/* Base */}
      <rect x="22" y="49" width="20" height="5" rx="2.5" fill="#30302E" stroke="#B69A70" strokeWidth="1.4" />
    </svg>
  );
}
