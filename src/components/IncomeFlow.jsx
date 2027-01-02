import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Card from './ui/Card';
import { ICONS } from './ui/CategoryIcon';
import { useSeen } from './ui/InView';
import { useChartTheme } from '../hooks/useChartTheme';
import { categoryPhoto, withVisual } from '../utils/categoryVisual';
import { FAMILIES, moneyFlow } from '../utils/flow';

// Papier, encre et rubans de l'affiche modèle ; `dot` : même teinte, plus soutenue, pour les grains en mouvement
const LOOK = {
  light: {
    paper: '#E9EBE0', ink: '#1F2E55', bar: '#0B0B0B', neutral: '#B4B5B8',
    home: ['#C00000', '#8E0000'], daily: ['#7A7386', '#4B4556'], family: ['#BFB48F', '#857A52'],
    outing: ['#5E77A8', '#1F2E55'], invest: ['#FBB03B', '#B97400'], saving: ['#35706A', '#17403B'],
  },
  dark: {
    paper: '#1D2330', ink: '#E6E9DC', bar: '#F4F4EC', neutral: '#5B6070',
    home: ['#D9473F', '#FFA39C'], daily: ['#8F869E', '#D6CFE3'], family: ['#B8AD86', '#F0E7C6'],
    outing: ['#6F8AC0', '#C3D3F5'], invest: ['#FBB03B', '#FFE0A3'], saving: ['#4B958D', '#A9E4DC'],
  },
};
// Hauteur de chaque étage, de haut en bas
const Y = { circle: 24, source: 168, split: 300, family: 430, target: 570, label: 752, photo: 798, end: 838 };
const SLOT = 19; // largeur minimale d'une destination, pour écrire son nom à la verticale
const amount = (v) => Math.round(v).toLocaleString('fr-FR');
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trim()}…` : s);

/** Position de chaque ruban à chaque étage : tout garde la même échelle, donc la même largeur de haut en bas. */
function layout({ sources, targets, total, expense }, left, width) {
  const gap = 5;
  // Échelle la plus grande qui laisse tenir toutes les destinations, les plus petites ayant au moins leur place
  let [lo, hi] = [0, width / total];
  const need = (k) => targets.reduce((s, t) => s + Math.max(t.value * k, SLOT) + gap, -gap);
  for (let i = 0; i < 30; i++) {
    const k = (lo + hi) / 2;
    if (need(k) <= width) lo = k;
    else hi = k;
  }
  const k = lo;
  const row = (nodes, space) => {
    const w = nodes.reduce((s, n) => s + n.value * k, 0) + space * (nodes.length - 1);
    let x = left + (width - w) / 2;
    return nodes.map((n) => {
      const node = { ...n, x, w: n.value * k };
      x += node.w + space;
      return node;
    });
  };
  const tops = row(sources, Math.min(46, width / 8));
  const spent = targets.filter((t) => !['invest', 'saving'].includes(t.family));
  const rest = targets.filter((t) => ['invest', 'saving'].includes(t.family));
  const sum = (list) => list.reduce((s, t) => s + t.value, 0);
  const splits = row(
    [
      { id: 'expense', name: 'Dépenses', value: expense, list: spent },
      { id: 'net', name: rest.some((t) => t.family === 'saving') ? 'Épargne' : 'Investissements', value: sum(rest), list: rest, secret: rest.some((t) => t.family === 'saving') },
    ].filter((n) => n.value > 0),
    26,
  );
  const families = row(
    FAMILIES.map((f) => ({ ...f, name: f.label, list: targets.filter((t) => t.family === f.id) }))
      .map((f) => ({ ...f, value: sum(f.list), secret: f.id === 'saving' }))
      .filter((f) => f.value > 0),
    14,
  );
  // Bord gauche de chaque destination dans un étage intermédiaire
  const inside = (nodes) => {
    const at = {};
    for (const n of nodes) {
      let x = n.x;
      for (const t of n.list) {
        at[t.id] = x;
        x += t.value * k;
      }
    }
    return at;
  };
  const atSplit = inside(splits);
  const atFamily = inside(families);
  let x = left + (width - need(k)) / 2;
  const ends = targets.map((t) => {
    const w = t.value * k;
    const slot = Math.max(w, SLOT);
    const end = { ...t, w, slot, cx: x + slot / 2, x: x + (slot - w) / 2, xSplit: atSplit[t.id], xFamily: atFamily[t.id] };
    x += slot + gap;
    return end;
  });
  // Un brin par couple source et destination : chaque source est répartie au prorata
  const strands = [];
  const filled = {};
  for (const s of tops) {
    let sx = s.x;
    for (const e of ends) {
      const w = (e.w * s.value) / total;
      const shift = filled[e.id] ?? 0;
      strands.push({ source: s, end: e, w, xs: [sx, e.xSplit + shift, e.xFamily + shift, e.x + shift] });
      sx += w;
      filled[e.id] = shift + w;
    }
  }
  return { tops, splits, families, ends, strands };
}

const STOPS = [Y.source, Y.split, Y.family, Y.target];
/** Ruban en S entre deux étages. */
const ribbon = (x0, y0, x1, y1, w, w1 = w) => {
  const m = (y0 + y1) / 2;
  const [a, b] = [Math.max(w, 0.8), Math.max(w1, 0.8)];
  return `M${x0} ${y0}C${x0} ${m} ${x1} ${m} ${x1} ${y1}H${x1 + b}C${x1 + b} ${m} ${x0 + a} ${m} ${x0 + a} ${y0}Z`;
};

/** Grains qui descendent le long des rubans, de la source à la destination. */
function Grains({ strands, look, width, focus, play }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const list = strands.filter((s) => !focus || s.end.id === focus || s.end.family === focus || s.source.id === focus);
    if (!play || !canvas || !list.length) return undefined;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * ratio;
    canvas.height = Y.end * ratio;
    const g = canvas.getContext('2d');
    g.scale(ratio, ratio);
    g.lineCap = 'round';
    // Plus un ruban est large, plus il porte de grains ; les plus fins en gardent quelques-uns
    const all = list.reduce((s, x) => s + x.w, 0);
    const weights = list.map((s) => Math.max(s.w, all * 0.012));
    const sum = weights.reduce((a, b) => a + b, 0);
    const pick = () => {
      let r = Math.random() * sum;
      return list[Math.max(0, weights.findIndex((w) => (r -= w) <= 0))];
    };
    const spawn = (p) => ({ s: pick(), lane: 0.1 + Math.random() * 0.8, p, v: 0.13 + Math.random() * 0.07 });
    const grains = Array.from({ length: Math.round(Math.min(320, width * 0.6)) }, () => spawn(Math.random()));
    const point = ({ s, lane }, p) => {
      const at = Math.min(2.9999, Math.max(0, p * 3));
      const i = Math.floor(at);
      const t = at - i;
      const x = s.xs[i] + (s.xs[i + 1] - s.xs[i]) * t * t * (3 - 2 * t);
      const y = STOPS[i] + (STOPS[i + 1] - STOPS[i]) * (1.5 * t * (1 - t) + t * t * t);
      return [x + lane * s.w, y];
    };
    let frame = 0;
    let before = 0;
    let onScreen = true;
    const draw = (now) => {
      frame = requestAnimationFrame(draw);
      if (!onScreen) return;
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      g.clearRect(0, 0, width, Y.end);
      grains.forEach((grain, i) => {
        grain.p += grain.v * dt;
        if (grain.p > 1.02) grains[i] = spawn(0);
        const { s, p } = grains[i];
        const [x0, y0] = point(grains[i], p - 0.02);
        const [x1, y1] = point(grains[i], p);
        g.globalAlpha = Math.min(1, p * 12, (1.02 - p) * 12) * 0.85;
        g.strokeStyle = look[s.end.family][1];
        g.lineWidth = Math.max(1.1, Math.min(2.6, s.end.w * 0.3));
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
      });
    };
    const io = new IntersectionObserver(([e]) => (onScreen = e.isIntersecting));
    io.observe(canvas);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [strands, look, width, focus, play]);
  return <canvas ref={ref} className="pointer-events-none absolute left-0 top-0" style={{ width, height: Y.end }} aria-hidden="true" />;
}

const STAGES = [
  ['Revenus', Y.circle - 14, Y.source],
  ['Répartition', Y.source, Y.split],
  ['Familles', Y.split, Y.family],
  ['Destinations', Y.family, Y.end],
];

function Drawing({ flow, look, width, focus, onFocus, hidden, play }) {
  const id = useId().replace(/:/g, '');
  const rail = width >= 640 ? 44 : 24;
  const left = rail + 8;
  const room = width - left - 8;
  const { tops, splits, families, ends, strands } = useMemo(() => layout(flow, left, room), [flow, left, room]);
  const lit = (e) => !focus || focus === e.id || focus === e.family;
  const value = (n) => (hidden && n.secret ? '••••' : amount(n.value));
  const halo = { stroke: look.paper, strokeWidth: 3, paintOrder: 'stroke', strokeLinejoin: 'round' };
  const pressable = (key) => ({ onClick: () => onFocus(focus === key ? null : key), style: { cursor: 'pointer' } });

  // Nom d'un étage intermédiaire : à plat au-dessus de sa barre s'il tient, sinon à la verticale
  const caption = (n, y) => {
    const text = `${cut(n.name, 18)} ${value(n)}`;
    const cx = n.x + n.w / 2;
    const flat = n.w + 8 >= text.length * 5.9;
    const two = !flat && n.w + 8 >= Math.max(n.name.length * 6.1, 40);
    const common = { fill: look.ink, fontSize: 11, fontWeight: 600, ...halo };
    if (flat) return <text {...common} x={cx} y={y - 9} textAnchor="middle">{text}</text>;
    if (two) return <text {...common} x={cx} textAnchor="middle"><tspan x={cx} y={y - 22}>{n.name}</tspan><tspan x={cx} y={y - 9}>{value(n)}</tspan></text>;
    return <text {...common} fontSize={10} transform={`translate(${cx} ${y - 7}) rotate(-90)`} dominantBaseline="central">{text}</text>;
  };

  // Sources : une pastille par source, reliée à sa barre
  const spread = (n, count) => left + (room * (n + 0.5)) / count;
  // Les cinq plus grosses dépenses : leur photo, au bout d'un fil
  const photos = ends
    .filter((e) => !['invest', 'saving'].includes(e.family) && e.id !== 'flow-rest')
    .sort((a, b) => b.value - a.value)
    .slice(0, 5)
    .sort((a, b) => a.cx - b.cx);
  const radius = Math.min(28, room / photos.length / 2 - 4);

  return (
    <div className="relative" style={{ height: Y.end }}>
      <svg width={width} height={Y.end} className="flow-reveal block" role="img" aria-label="Répartition des revenus entre les dépenses, les investissements et l'épargne">
        {/* Marge de gauche : nom des étages */}
        <line x1={rail} x2={rail} y1={6} y2={Y.end} stroke={look.ink} strokeOpacity={0.45} />
        {STAGES.map(([name, a, b]) => (
          <g key={name}>
            {b < Y.end && <line x1={rail} x2={rail + (width >= 640 ? 60 : 7)} y1={b} y2={b} stroke={look.ink} strokeOpacity={0.45} />}
            <text transform={`translate(${rail / 2} ${(a + b) / 2}) rotate(-90)`} textAnchor="middle" dominantBaseline="central" fill={look.ink} fontSize={width >= 640 ? 15 : 11} letterSpacing="0.08em">
              {name.toUpperCase()}
            </text>
          </g>
        ))}

        {/* De la pastille à la barre de chaque source */}
        {tops.map((s, i) => (
          <path key={s.id} d={ribbon(spread(i, tops.length) - 7, Y.circle, s.x, Y.source, 14, s.w)} fill={look.neutral} fillOpacity={0.5} />
        ))}

        {/* Rubans */}
        {strands.map((s) => (
          <path key={`${s.source.id}-${s.end.id}`} d={ribbon(s.xs[0], Y.source, s.xs[1], Y.split, s.w)} fill={look[s.end.family][0]} fillOpacity={lit(s.end) ? 0.5 : 0.1} className="flow-band" {...pressable(s.end.id)} />
        ))}
        {ends.map((e) => (
          <g key={e.id} fill={look[e.family][0]} fillOpacity={lit(e) ? 0.5 : 0.1} className="flow-band" {...pressable(e.id)}>
            <path d={ribbon(e.xSplit, Y.split, e.xFamily, Y.family, e.w)} />
            <path d={ribbon(e.xFamily, Y.family, e.x, Y.target, e.w)} />
          </g>
        ))}

        {/* Fils vers les photos */}
        {photos.map((e, i) => (
          <path key={e.id} d={ribbon(e.cx - SLOT / 2 + 2, Y.label, spread(i, photos.length) - 3, Y.photo, SLOT - 4, 6)} fill={look.neutral} fillOpacity={lit(e) ? 0.6 : 0.15} />
        ))}

        {/* Barres */}
        <g fill={look.bar}>
          {tops.map((n) => <rect key={n.id} x={n.x - 1} y={Y.source - 2} width={Math.max(n.w, 3) + 2} height={4} />)}
          {splits.map((n) => <rect key={n.id} x={n.x - 1} y={Y.split - 2} width={n.w + 2} height={4} />)}
          {families.map((n) => <rect key={n.id} x={n.x - 1} y={Y.family - 2} width={Math.max(n.w, 2) + 2} height={4} />)}
          {ends.map((n) => <rect key={n.id} x={n.cx - Math.max(n.w, 12) / 2} y={Y.target - 2} width={Math.max(n.w, 12)} height={4} />)}
        </g>

        {ends.map((e) => (
          <g key={e.id} opacity={lit(e) ? 1 : 0.35} className="flow-band" {...pressable(e.id)}>
            <rect x={e.cx - SLOT / 2 + 1} y={Y.target + 5} width={SLOT - 2} height={Y.label - Y.target - 5} fill={look[e.family][0]} fillOpacity={0.28} />
            <text transform={`translate(${e.cx} ${Y.target + 11}) rotate(90)`} dominantBaseline="central" fill={look.ink} fontSize={10.5}>
              {cut(e.name, 23)} <tspan fontWeight={700}>{value(e)}</tspan>
            </text>
          </g>
        ))}

        {/* Pastilles des sources et photos des plus grosses dépenses */}
        {tops.map((s, i) => {
          const Icon = ICONS[withVisual(s).icon] ?? ICONS.Wallet;
          const cx = spread(i, tops.length);
          return (
            <g key={s.id}>
              <circle cx={cx} cy={Y.circle} r={20} fill={look.paper} stroke={look.ink} strokeWidth={1.5} />
              <Icon x={cx - 10} y={Y.circle - 10} width={20} height={20} color={look.ink} strokeWidth={1.7} />
            </g>
          );
        })}
        {photos.map((e, i) => {
          const cx = spread(i, photos.length);
          const photo = categoryPhoto(e);
          const Icon = ICONS[withVisual(e).icon] ?? ICONS.Circle;
          return (
            <g key={e.id} opacity={lit(e) ? 1 : 0.35} className="flow-band" {...pressable(e.id)}>
              <clipPath id={`${id}-${i}`}><circle cx={cx} cy={Y.photo + 6} r={radius} /></clipPath>
              <circle cx={cx} cy={Y.photo + 6} r={radius} fill={look.paper} />
              {photo ? (
                <image href={photo} x={cx - radius} y={Y.photo + 6 - radius} width={radius * 2} height={radius * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}-${i})`} style={{ filter: 'grayscale(1)' }} />
              ) : (
                <Icon x={cx - 11} y={Y.photo - 5} width={22} height={22} color={look.ink} strokeWidth={1.6} />
              )}
              <circle cx={cx} cy={Y.photo + 6} r={radius} fill="none" stroke={look[e.family][0]} strokeWidth={2} />
            </g>
          );
        })}
      </svg>
      <Grains strands={strands} look={look} width={width} focus={focus} play={play} />
      {/* Noms des étages, au-dessus des grains pour rester lisibles */}
      <svg width={width} height={Y.end} className="flow-reveal pointer-events-none absolute left-0 top-0">
        {tops.map((n) => <g key={n.id}>{caption(n, Y.source)}</g>)}
        {splits.map((n) => <g key={n.id}>{caption(n, Y.split)}</g>)}
        {families.filter((n) => n.w >= 9 && !splits.some((m) => m.name === n.name)).map((n) => <g key={n.id}>{caption(n, Y.family)}</g>)}
      </svg>
    </div>
  );
}

/**
 * Flux des revenus de la période, de haut en bas : sources, dépenses ou épargne, familles, puis chaque destination.
 * La largeur d'un ruban est proportionnelle au montant. `hidden` : revenus et épargne ni écrits ni dessinés.
 */
export default function IncomeFlow({ transactions, categories, range, label, hidden = false, action }) {
  const { dark } = useChartTheme();
  const look = LOOK[dark ? 'dark' : 'light'];
  const [ref, seen] = useSeen();
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  const [focus, setFocus] = useState(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const wide = width >= 640;
  const flow = useMemo(
    () => moneyFlow(transactions, categories, range.from, range.to, { hidden, maxTargets: wide ? 16 : 10 }),
    [transactions, categories, range.from, range.to, hidden, wide],
  );
  useEffect(() => setFocus(null), [flow]);

  const families = FAMILIES.filter((f) => flow.targets.some((t) => t.family === f.id));
  const chosen = flow.targets.find((t) => t.id === focus) ?? families.find((f) => f.id === focus);
  const chosenValue = chosen && (chosen.value ?? flow.targets.filter((t) => t.family === chosen.id).reduce((s, t) => s + t.value, 0));
  const base = hidden ? flow.total : flow.income;
  return (
    <Card title="Flux des revenus" subtitle={hidden ? `${label} · revenus et épargne masqués` : `${label} · du revenu à sa destination, en MAD`} action={action}>
      <div ref={ref} className={`-mx-3 overflow-hidden rounded-2xl px-2 py-4 sm:mx-0 sm:px-5 ${seen ? '' : 'await-view'}`} style={{ background: look.paper, color: look.ink }}>
        <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 px-1">
          {families.map((f) => {
            const Icon = ICONS[f.icon] ?? ICONS.Circle;
            return (
              <button key={f.id} type="button" aria-pressed={focus === f.id} onClick={() => setFocus(focus === f.id ? null : f.id)} className="flex min-h-[32px] items-center gap-1.5 text-[12px] transition-opacity" style={{ opacity: !focus || focus === f.id || chosen?.family === f.id ? 1 : 0.4 }}>
                <Icon size={15} strokeWidth={1.9} />
                <span className="h-3 w-3" style={{ background: look[f.id][0] }} />
                {f.label}
              </button>
            );
          })}
        </div>
        <div ref={box}>
          {width > 0 && flow.total > 0 && (
            <Drawing key={`${range.from}-${range.to}-${hidden}`} flow={flow} look={look} width={width} focus={focus} onFocus={setFocus} hidden={hidden} play={seen} />
          )}
          {flow.total <= 0 && <p className="py-16 text-center text-[13px]">Aucun mouvement sur cette période.</p>}
        </div>
        {flow.total > 0 && (
          <p className="mt-3 min-h-[36px] px-1 text-[12px]" role="status">
            {chosen ? (
              <>
                <b>{chosen.name ?? chosen.label}</b> : {amount(chosenValue)} MAD
                {base > 0 && `, soit ${((chosenValue / base) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % ${hidden ? 'des sorties' : 'des revenus'}`}
              </>
            ) : (
              'Touchez une bande pour la suivre. Chaque source de revenu est répartie au prorata.'
            )}
          </p>
        )}
      </div>
    </Card>
  );
}
