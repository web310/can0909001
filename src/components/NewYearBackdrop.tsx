import React from 'react';

interface SparkConfig {
  left: string;
  size: number;
  duration: string;
  delay: string;
  drift: string;
  opacity: number;
}

const GOLD_SPARKS: SparkConfig[] = [
  { left: '4%', size: 4, duration: '15s', delay: '-2s', drift: '14px', opacity: 0.65 },
  { left: '9%', size: 6, duration: '19s', delay: '-8s', drift: '-16px', opacity: 0.5 },
  { left: '15%', size: 3, duration: '14s', delay: '-5s', drift: '12px', opacity: 0.7 },
  { left: '21%', size: 5, duration: '21s', delay: '-11s', drift: '18px', opacity: 0.48 },
  { left: '27%', size: 4, duration: '16s', delay: '-4s', drift: '-14px', opacity: 0.6 },
  { left: '33%', size: 7, duration: '23s', delay: '-14s', drift: '16px', opacity: 0.35 },
  { left: '40%', size: 3, duration: '17s', delay: '-7s', drift: '-12px', opacity: 0.62 },
  { left: '46%', size: 5, duration: '20s', delay: '-1s', drift: '15px', opacity: 0.45 },
  { left: '53%', size: 4, duration: '15s', delay: '-9s', drift: '-16px', opacity: 0.58 },
  { left: '59%', size: 6, duration: '22s', delay: '-15s', drift: '18px', opacity: 0.42 },
  { left: '66%', size: 3, duration: '16s', delay: '-6s', drift: '-14px', opacity: 0.68 },
  { left: '72%', size: 5, duration: '19s', delay: '-12s', drift: '15px', opacity: 0.52 },
  { left: '78%', size: 4, duration: '17s', delay: '-3s', drift: '-18px', opacity: 0.6 },
  { left: '84%', size: 7, duration: '24s', delay: '-16s', drift: '14px', opacity: 0.34 },
  { left: '90%', size: 4, duration: '15s', delay: '-8s', drift: '-12px', opacity: 0.62 },
  { left: '96%', size: 5, duration: '20s', delay: '-10s', drift: '16px', opacity: 0.46 },
];

export const NewYearBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-30 overflow-hidden select-none"
    >
      {/* Subtle champagne gold celestial glow at top edges */}
      <div
        className="absolute inset-x-0 top-0 h-56 opacity-45"
        style={{
          background:
            'radial-gradient(ellipse 68% 58% at 50% -18%, rgba(240, 203, 112, 0.28), transparent 72%)',
        }}
      />

      {/* Delicate rising golden shimmer dust */}
      {GOLD_SPARKS.map((spark, idx) => (
        <span
          key={idx}
          className="ny-spark"
          style={
            {
              left: spark.left,
              width: `${spark.size}px`,
              height: `${spark.size}px`,
              opacity: spark.opacity,
              animationDuration: spark.duration,
              animationDelay: spark.delay,
              '--ny-drift': spark.drift,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
