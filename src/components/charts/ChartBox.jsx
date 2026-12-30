import { ResponsiveContainer } from 'recharts';
import { useSeen } from '../ui/InView';

/** Remplace ResponsiveContainer : le graphique n'est monté, donc animé, qu'une fois à l'écran. Sa place est réservée. */
export default function ChartBox({ height = '100%', children }) {
  const [ref, seen] = useSeen();
  return (
    <div ref={ref} style={{ width: '100%', height }}>
      {seen && (
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      )}
    </div>
  );
}
