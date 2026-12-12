/**
 * Meze Mascot: Matte charcoal & aged brass (#B69A70) robot
 * with Ohrid filigree loop crown and subtle Vezilka geometric stitch detailing.
 * States: 'waving' | 'win' | 'fail' | 'head'
 */
const SPRITES = {
  waving: '/images/meze-waving.png',
  win: '/images/meze-win.png',
  fail: '/images/meze-fail.png',
  head: '/images/meze-head.png'
};

export default function MezeMascot({ state = 'waving', size = 64, className = '' }) {
  const src = SPRITES[state] || SPRITES.waving;

  return (
    <img
      src={src}
      alt={`Meze (${state})`}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 object-contain select-none transition-transform duration-200 ${className}`}
      draggable={false}
    />
  );
}
