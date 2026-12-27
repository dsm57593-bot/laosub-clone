const stars = Array.from({ length: 52 }, (_, index) => ({
  left: `${(index * 37 + 11) % 100}%`,
  top: `${(index * 61 + 7) % 100}%`,
  delay: `${(index % 9) * 0.7}s`,
  duration: `${2.2 + (index % 5) * 0.55}s`,
  size: `${index % 7 === 0 ? 2 : 1}px`,
}));

const meteors = [
  { top: '8%', left: '84%', delay: '1.5s' },
  { top: '22%', left: '55%', delay: '6s' },
  { top: '3%', left: '31%', delay: '10.5s' },
  { top: '37%', left: '96%', delay: '15s' },
];

export default function Starfield() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <div className="starfield-glow absolute inset-0" />
      {stars.map((star, index) => (
        <span
          key={`star-${index}`}
          className="twinkling-star absolute rounded-full bg-white"
          style={{
            left: star.left,
            top: star.top,
            width: star.size,
            height: star.size,
            animationDelay: star.delay,
            animationDuration: star.duration,
          }}
        />
      ))}
      {meteors.map((meteor, index) => (
        <span
          key={`meteor-${index}`}
          className="shooting-star absolute"
          style={{ top: meteor.top, left: meteor.left, animationDelay: meteor.delay }}
        />
      ))}
    </div>
  );
}
