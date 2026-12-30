import { useEffect, useRef, useState } from 'react';

const SHARE = 0.35; // part de l'élément (ou de l'écran, s'il est très haut) à voir avant de démarrer

/** [ref, seen] : `seen` passe à true quand l'élément arrive à l'écran, et y reste. */
export function useSeen() {
  const ref = useRef(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return undefined;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && (e.intersectionRatio >= SHARE || e.intersectionRect.height >= window.innerHeight * SHARE)) setSeen(true);
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen];
}

/** Bloc dont les animations CSS restent en pause tant qu'il n'est pas à l'écran. */
export default function InView({ as: Tag = 'div', className = '', children, ...rest }) {
  const [ref, seen] = useSeen();
  return (
    <Tag ref={ref} className={`${className} ${seen ? '' : 'await-view'}`} {...rest}>
      {children}
    </Tag>
  );
}
