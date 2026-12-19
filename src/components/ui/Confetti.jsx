/**
 * Confettis festifs posés derrière le contenu d'une carte (meilleur mois…).
 * Dessinés en SVG à des positions fixes (pas de hasard : même rendu à chaque affichage),
 * ils scintillent doucement (classe .confetto, voir index.css).
 */
const COLORS = ['#F2B33D', '#E8613C', '#2E9BD6', '#2E9D62', '#D946EF', '#F43F5E'];

// Positions en % de la carte, forme (0 rond, 1 bande, 2 serpentin), rotation, délai
const PIECES = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 37 + 11) % 100,
  y: (i * 53 + 7) % 100,
  shape: i % 3,
  color: COLORS[i % COLORS.length],
  rot: (i * 47) % 180,
  delay: (i % 8) * 0.22,
}));

export default function Confetti({ className = '' }) {
  return (
    <svg className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} aria-hidden="true">
      {PIECES.map((p, i) => {
        const style = { animationDelay: `${p.delay}s`, transformBox: 'fill-box', transformOrigin: 'center' };
        if (p.shape === 0) return <circle key={i} cx={`${p.x}%`} cy={`${p.y}%`} r="3" fill={p.color} className="confetto" style={style} />;
        if (p.shape === 1)
          return (
            <svg key={i} x={`${p.x}%`} y={`${p.y}%`} overflow="visible">
              <rect x="-5" y="-2" width="10" height="4" rx="1.2" fill={p.color} transform={`rotate(${p.rot})`} className="confetto" style={style} />
            </svg>
          );
        return (
          <svg key={i} x={`${p.x}%`} y={`${p.y}%`} overflow="visible">
            <path d="M -6 0 q 3 -5 6 0 t 6 0" stroke={p.color} strokeWidth="2" fill="none" strokeLinecap="round" transform={`rotate(${p.rot})`} className="confetto" style={style} />
          </svg>
        );
      })}
    </svg>
  );
}
