import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';

const photos = [
  ['clean-7641351.jpg', '50% 50%'],
  ['clean-9462740.jpg', '50% 50%'],
  ['clean-3770238.jpg', '50% 40%'],
  ['hero-interior.svg', '60% 50%'],
  ['precision.svg', '50% 50%'],
  ['cleaning.svg', '50% 50%'],
];
const copy = {
  de: ['Reinigungsbilder', 'Vorheriges Bild', 'Nächstes Bild', 'Diashow pausieren', 'Diashow abspielen'],
  en: ['Cleaning gallery', 'Previous image', 'Next image', 'Pause slideshow', 'Play slideshow'],
  fr: ['Photos de nettoyage', 'Image précédente', 'Image suivante', 'Mettre en pause', 'Lire le diaporama'],
};

export default function HeroSlider({ lang }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [visible, setVisible] = useState(true);
  const root = useRef(null);
  const labels = copy[lang] || copy.en;
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(preference.matches);
    sync(); preference.addEventListener('change', sync);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(root.current);
    return () => { preference.removeEventListener('change', sync); observer.disconnect(); };
  }, []);
  useEffect(() => {
    if (paused || reduced || !visible) return;
    const timer = setInterval(() => {
      if (!document.hidden) setActive(index => (index + 1) % photos.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [paused, reduced, visible]);
  const move = direction => { setPaused(true); setActive(index => (index + direction + photos.length) % photos.length); };
  return <div className="hero-slider" ref={root} role="region" aria-label={labels[0]} data-active={active}>
    <div className="bau-hero-photo" aria-hidden="true">{photos.map(([file, position], index) =>
      <img key={file} src={`/images/${file}`} alt="" className={`hero-slide ${index === active ? 'is-active' : ''}`} style={{objectPosition:position}} fetchPriority={index === 0 ? 'high' : 'low'} decoding="async"/>
    )}</div>
    <div className="hero-slider-controls">
      <button type="button" onClick={() => move(-1)} aria-label={labels[1]}><ChevronLeft size={18}/></button>
      <span className="hero-slide-count">{String(active + 1).padStart(2,'0')} <span>/ {String(photos.length).padStart(2,'0')}</span></span>
      <button type="button" onClick={() => move(1)} aria-label={labels[2]}><ChevronRight size={18}/></button>
      <button type="button" aria-label={labels[paused || reduced ? 4 : 3]} onClick={() => {setPaused(!(paused || reduced));setReduced(false);}}>{paused || reduced ? <Play size={16}/> : <Pause size={16}/>}</button>
    </div>
  </div>;
}
