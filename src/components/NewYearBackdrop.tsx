import React from 'react';

interface SparkConfig {
  left: string;
  size: number;
  duration: string;
  delay: string;
  drift: string;
  opacity: number;
}

interface ConfettiConfig {
  left: string;
  width: number;
  height: number;
  duration: string;
  delay: string;
  drift: string;
  opacity: number;
}

interface BurstConfig {
  side: 'left' | 'right';
  offsetX: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
}

const GOLD_SPARKS: SparkConfig[] = [
  { left: '2%', size: 5, duration: '11s', delay: '-1s', drift: '14px', opacity: 0.85 },
  { left: '5%', size: 4, duration: '14s', delay: '-6s', drift: '-10px', opacity: 0.72 },
  { left: '9%', size: 6, duration: '16s', delay: '-9s', drift: '16px', opacity: 0.65 },
  { left: '14%', size: 3, duration: '12s', delay: '-3s', drift: '-12px', opacity: 0.75 },
  { left: '22%', size: 4, duration: '18s', delay: '-11s', drift: '14px', opacity: 0.45 },
  { left: '34%', size: 3, duration: '19s', delay: '-7s', drift: '-14px', opacity: 0.35 },
  { left: '66%', size: 3, duration: '20s', delay: '-5s', drift: '12px', opacity: 0.35 },
  { left: '78%', size: 4, duration: '17s', delay: '-13s', drift: '-14px', opacity: 0.48 },
  { left: '85%', size: 4, duration: '12s', delay: '-2s', drift: '12px', opacity: 0.74 },
  { left: '90%', size: 6, duration: '15s', delay: '-8s', drift: '-16px', opacity: 0.68 },
  { left: '94%', size: 4, duration: '13s', delay: '-4s', drift: '10px', opacity: 0.78 },
  { left: '97%', size: 5, duration: '11s', delay: '-10s', drift: '-14px', opacity: 0.82 },
];

const RED_CONFETTI: ConfettiConfig[] = [
  { left: '3%', width: 6, height: 11, duration: '13s', delay: '-1s', drift: '20px', opacity: 0.82 },
  { left: '7%', width: 5, height: 9, duration: '16s', delay: '-7s', drift: '-18px', opacity: 0.72 },
  { left: '12%', width: 6, height: 10, duration: '14s', delay: '-10s', drift: '22px', opacity: 0.68 },
  { left: '18%', width: 5, height: 8, duration: '18s', delay: '-4s', drift: '-14px', opacity: 0.5 },
  { left: '82%', width: 5, height: 9, duration: '17s', delay: '-5s', drift: '16px', opacity: 0.52 },
  { left: '88%', width: 6, height: 11, duration: '13s', delay: '-9s', drift: '-22px', opacity: 0.7 },
  { left: '92%', width: 5, height: 10, duration: '15s', delay: '-2s', drift: '18px', opacity: 0.76 },
  { left: '96%', width: 6, height: 11, duration: '12s', delay: '-6s', drift: '-20px', opacity: 0.84 },
];

const FIRECRACKER_BURSTS: BurstConfig[] = [
  { side: 'left', offsetX: '1.5%', top: '34%', size: 68, delay: '0s', duration: '3.8s' },
  { side: 'left', offsetX: '3.5%', top: '62%', size: 54, delay: '-1.9s', duration: '4.4s' },
  { side: 'right', offsetX: '1.5%', top: '38%', size: 66, delay: '-1.1s', duration: '4.1s' },
  { side: 'right', offsetX: '3.5%', top: '68%', size: 56, delay: '-2.8s', duration: '4.5s' },
];

const BURST_ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

const FirecrackerStringSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    width="56"
    height="196"
    viewBox="0 0 56 196"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    {/* Hanging gold cord */}
    <line x1="28" y1="0" x2="28" y2="20" stroke="#f5b935" strokeWidth="2.5" />
    {/* Gold hanger ring */}
    <circle cx="28" cy="24" r="5" stroke="#f5b935" strokeWidth="2.5" fill="#c81e1e" />
    {/* Diamond festive header */}
    <polygon points="28,30 46,48 28,66 10,48" fill="#c81e1e" stroke="#f5b935" strokeWidth="2" />
    <polygon points="28,36 40,48 28,60 16,48" fill="#a61616" stroke="#ffca47" strokeWidth="1" />
    <circle cx="28" cy="48" r="4.5" fill="#f5b935" />
    {/* Central fuse braid */}
    <line x1="28" y1="66" x2="28" y2="162" stroke="#d9921b" strokeWidth="2.5" />
    {/* Alternating stacked red firecracker tubes */}
    {[72, 86, 100, 114, 128, 142].map((y, idx) => {
      const isEven = idx % 2 === 0;
      return (
        <g key={y}>
          {/* Left firecracker */}
          <rect
            x={isEven ? 7 : 9}
            y={y}
            width="18"
            height="8"
            rx="2"
            transform={`rotate(${isEven ? -22 : -14} ${isEven ? 16 : 18} ${y + 4})`}
            fill={isEven ? '#d92626' : '#b81717'}
            stroke="#f5b935"
            strokeWidth="0.9"
          />
          {/* Right firecracker */}
          <rect
            x={isEven ? 31 : 29}
            y={y}
            width="18"
            height="8"
            rx="2"
            transform={`rotate(${isEven ? 22 : 14} ${isEven ? 40 : 38} ${y + 4})`}
            fill={isEven ? '#b81717' : '#d92626'}
            stroke="#f5b935"
            strokeWidth="0.9"
          />
        </g>
      );
    })}
    {/* Sparkling lit bottom tip */}
    <circle cx="28" cy="164" r="9" fill="#ffca47" fillOpacity="0.32" />
    <circle cx="28" cy="164" r="5" fill="#fff5cc" />
    <path
      d="M28 153 L30 162 L39 164 L30 166 L28 175 L26 166 L17 164 L26 162 Z"
      fill="#ffe08a"
    />
    {/* Gold sparks trailing */}
    <circle cx="16" cy="175" r="2" fill="#ffca47" />
    <circle cx="40" cy="174" r="2" fill="#f5b935" />
    <circle cx="22" cy="184" r="1.5" fill="#fff0b3" />
    <circle cx="35" cy="186" r="1.8" fill="#ff9f43" />
  </svg>
);

export const NewYearBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-30 overflow-hidden select-none"
    >
      {/* Warm festive crimson & imperial gold halo at top edge */}
      <div
        className="absolute inset-x-0 top-0 h-52 opacity-50"
        style={{
          background:
            'radial-gradient(ellipse 72% 60% at 50% -22%, rgba(245, 185, 53, 0.34), rgba(200, 30, 30, 0.14) 55%, transparent 78%)',
        }}
      />

      {/* Left corner hanging firecracker string (hidden on very small phones so content stays roomy) */}
      <div className="hidden md:block absolute top-[88px] left-1 lg:left-2 ny-lantern-sway opacity-90 drop-shadow-[0_4px_12px_rgba(200,30,30,0.45)]">
        <FirecrackerStringSvg />
      </div>

      {/* Right corner hanging firecracker string */}
      <div className="hidden md:block absolute top-[88px] right-1 lg:right-2 ny-lantern-sway-alt opacity-90 drop-shadow-[0_4px_12px_rgba(200,30,30,0.45)]">
        <FirecrackerStringSvg />
      </div>

      {/* Periodic firecracker spark bursts along far edges */}
      {FIRECRACKER_BURSTS.map((burst, idx) => (
        <div
          key={idx}
          className="hidden sm:block absolute"
          style={{
            [burst.side]: burst.offsetX,
            top: burst.top,
            width: `${burst.size}px`,
            height: `${burst.size}px`,
          }}
        >
          <div
            className="ny-burst-ring relative w-full h-full"
            style={{ animationDelay: burst.delay, animationDuration: burst.duration }}
          >
            {BURST_ANGLES.map((deg) => (
              <span
                key={deg}
                className="absolute left-1/2 top-1/2 w-1.5 h-1.5 -ml-[3px] -mt-[3px] rounded-full"
                style={{
                  background:
                    deg % 60 === 0
                      ? 'radial-gradient(circle, #fff8d6 0%, #f5b935 70%, transparent 100%)'
                      : 'radial-gradient(circle, #ffe08a 0%, #e02424 75%, transparent 100%)',
                  transform: `rotate(${deg}deg) translateX(${burst.size * 0.42}px)`,
                }}
              />
            ))}
          </div>
          <span
            className="ny-burst-core absolute left-1/2 top-1/2 -ml-3 -mt-3 w-6 h-6 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255,248,214,0.95) 0%, rgba(245,185,53,0.75) 45%, rgba(200,30,30,0.18) 75%, transparent 100%)',
              animationDelay: burst.delay,
              animationDuration: burst.duration,
            }}
          />
        </div>
      ))}

      {/* Fluttering red firecracker paper confetti scraps along edges */}
      {RED_CONFETTI.map((c, idx) => (
        <span
          key={`confetti-${idx}`}
          className="ny-confetti"
          style={
            {
              left: c.left,
              width: `${c.width}px`,
              height: `${c.height}px`,
              opacity: c.opacity,
              animationDuration: c.duration,
              animationDelay: c.delay,
              '--ny-drift': c.drift,
            } as React.CSSProperties
          }
        />
      ))}

      {/* Rising golden firecracker sparks */}
      {GOLD_SPARKS.map((spark, idx) => (
        <span
          key={`spark-${idx}`}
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
