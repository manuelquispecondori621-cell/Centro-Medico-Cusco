'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export type BrandSymbolTheme = 'color' | 'dark' | 'mono-navy' | 'mono-white';

export interface BrandSymbolProps {
  size?: number | string;
  theme?: BrandSymbolTheme;
  simplified?: boolean;
  className?: string;
  title?: string;
}

const SUN_ANGLES = [-75, -55, -35, -15, 5, 25, 45, 65, 85, 105, 125] as const;

/**
 * Emblema vectorial oficial de Centro Médico Cusco.
 * Geometría exacta: cruz médica azul marino (#163F73), sol andino dorado (#E7AE39)
 * con 11 rayos, montañas andinas con nieve (#138092), muro de piedra inca (#C59B6D)
 * recortado dentro del arco envolvente verde azulado y vara de Asclepio centrada.
 */
export function BrandSymbol({
  size = 40,
  theme = 'color',
  className,
  title = 'Logotipo Centro Médico Cusco',
}: BrandSymbolProps): React.JSX.Element {
  const uid = React.useId().replace(/:/g, '');
  const clipId = `cmc-inca-clip-${uid}`;

  const isMono = theme === 'mono-navy' || theme === 'mono-white';
  const isDark = theme === 'dark';

  const monoInk = theme === 'mono-white' ? '#FFFFFF' : '#163F73';
  const monoCutout = theme === 'mono-white' ? '#0C2947' : '#FFFFFF';

  const crossFill = isMono ? monoInk : isDark ? '#2B6CB0' : '#163F73';
  const sunFill = isMono ? monoInk : '#E7AE39';
  const tealFill = isMono ? monoInk : isDark ? '#1CA3B8' : '#138092';
  const stoneFill = isMono ? monoInk : '#C59B6D';
  const negativeSpace = isMono ? monoCutout : isDark ? '#0C2947' : '#FFFFFF';
  const snowFill = isMono ? monoCutout : '#FFFFFF';
  const rodOutline = isMono ? monoInk : isDark ? '#0C2947' : '#138092';
  const rodFill = isMono ? monoCutout : '#FFFFFF';
  const snakeEye = isMono ? monoInk : '#138092';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="76 54 442 396"
      width={size}
      height={size}
      role="img"
      aria-label={title}
      className={cn('shrink-0 select-none', className)}
    >
      <title>{title}</title>
      <defs>
        <clipPath id={clipId}>
          <circle cx="300" cy="240" r="176" />
        </clipPath>
      </defs>

      {/* 1. CRUZ MÉDICA AZUL MARINO (Superior izquierda, esquinas redondeadas) */}
      <g id="cruz-medica" fill={crossFill}>
        <rect x="176" y="72" width="96" height="200" rx="22" />
        <rect x="92" y="148" width="208" height="96" rx="22" />
      </g>

      {/* 2. SOL DORADO CON 11 RAYOS RADIALES (Superior derecha) */}
      <g id="sol-andino" fill={sunFill}>
        <circle cx="362" cy="138" r="38" />
        {SUN_ANGLES.map((deg) => (
          <ellipse
            key={deg}
            cx="362"
            cy="81"
            rx="4"
            ry="13"
            transform={`rotate(${deg} 362 138)`}
          />
        ))}
      </g>

      {/* 3. MONTAÑAS ANDINAS CON ESPACIO NEGATIVO Y NIEVE */}
      <g id="montanas-andinas">
        <path
          d="M 176 312 L 176 254 L 246 168 L 274 192 L 334 114 L 392 192 L 424 162 L 486 244 L 486 312 Z"
          fill={negativeSpace}
          stroke={negativeSpace}
          strokeWidth="18"
          strokeLinejoin="round"
        />
        <path
          d="M 180 314 L 180 256 L 248 172 L 274 196 L 334 118 L 392 196 L 424 166 L 482 244 L 482 314 Z"
          fill={tealFill}
          stroke={tealFill}
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <path
          d="M 205 246 L 248 192 L 272 214 L 334 142 L 352 178 L 330 164 L 284 218 L 254 206 L 222 242 Z"
          fill={snowFill}
        />
        <path
          d="M 402 204 L 424 182 L 456 220 L 424 202 L 414 222 Z"
          fill={snowFill}
        />
      </g>

      {/* 4. MURO DE PIEDRA INCA (Recortado dentro del arco inferior) */}
      <g id="muro-inca" clipPath={`url(#${clipId})`}>
        <rect x="120" y="310" width="360" height="120" fill={negativeSpace} />
        <g fill={stoneFill}>
          {/* Fila 1 (superior) */}
          <rect x="135" y="315" width="76" height="30" rx="5" />
          <rect x="217" y="313" width="60" height="32" rx="5" />
          <rect x="283" y="315" width="54" height="30" rx="5" />
          <rect x="343" y="313" width="68" height="32" rx="5" />
          <rect x="417" y="315" width="60" height="30" rx="5" />
          {/* Fila 2 (media) */}
          <rect x="155" y="351" width="52" height="32" rx="5" />
          <rect x="213" y="351" width="74" height="32" rx="5" />
          <rect x="293" y="351" width="64" height="32" rx="5" />
          <rect x="363" y="351" width="76" height="32" rx="5" />
          <rect x="445" y="351" width="40" height="32" rx="5" />
          {/* Fila 3 (inferior) */}
          <rect x="195" y="389" width="70" height="32" rx="5" />
          <rect x="271" y="389" width="62" height="32" rx="5" />
          <rect x="339" y="389" width="72" height="32" rx="5" />
        </g>
      </g>

      {/* 5. ARCO / MEDIA LUNA INFERIOR ENVOLVENTE EN VERDE AZULADO */}
      <path
        id="arco-envolvente"
        d="M 116 258 A 186 186 0 0 0 468 158"
        fill="none"
        stroke={tealFill}
        strokeWidth="20"
        strokeLinecap="round"
      />

      {/* 6. VARA DE ASCLEPIO (Centrada en x=305 con contorno verde azulado) */}
      <g id="vara-asclepio">
        <g
          stroke={rodOutline}
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill={rodOutline}
        >
          <circle cx="305" cy="212" r="11" />
          <line x1="305" y1="222" x2="305" y2="412" />
          <path
            d="M 305 402 C 326 392, 328 370, 305 360 C 280 350, 278 326, 305 316 C 334 304, 336 276, 305 264 C 272 252, 274 228, 305 232 C 322 234, 334 234, 344 242"
            fill="none"
          />
          <ellipse cx="342" cy="242" rx="11" ry="6.5" transform="rotate(14 342 242)" />
        </g>
        <g
          stroke={rodFill}
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill={rodFill}
        >
          <circle cx="305" cy="212" r="9.5" stroke="none" />
          <polygon points="301,220 309,220 307,406 305,418 303,406" stroke="none" />
          <path
            d="M 305 402 C 326 392, 328 370, 305 360 C 280 350, 278 326, 305 316 C 334 304, 336 276, 305 264 C 272 252, 274 228, 305 232 C 322 234, 334 234, 344 242"
            fill="none"
          />
          <ellipse cx="342" cy="242" rx="10" ry="5.5" transform="rotate(14 342 242)" stroke="none" />
        </g>
        <circle cx="344" cy="240.5" r="1.7" fill={snakeEye} />
        <path
          d="M 351 245 L 360 248 M 360 248 L 365 245 M 360 248 L 364 252"
          stroke={rodFill}
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
}
