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

/**
 * Símbolo vectorial SVG de Centro Médico Cusco.
 * Capas semánticas: arco turquesa escudo, cruz médica azul, sol dorado,
 * montañas andinas, base de sillares incas y vara de Esculapio con serpiente.
 */
export function BrandSymbol({
  size = 40,
  theme = 'color',
  simplified,
  className,
  title = 'Símbolo Centro Médico Cusco',
}: BrandSymbolProps): React.JSX.Element {
  const uid = React.useId().replace(/:/g, '');
  const numericSize = typeof size === 'number' ? size : Number.parseInt(size, 10);
  const isCompact = simplified ?? (!Number.isNaN(numericSize) && numericSize <= 28);

  const isMono = theme === 'mono-navy' || theme === 'mono-white';
  const isDark = theme === 'dark';

  const monoInk = theme === 'mono-white' ? '#FFFFFF' : '#123D67';
  const monoCutout = theme === 'mono-white' ? '#0C2947' : '#FFFFFF';

  const arcStroke = isMono ? monoInk : `url(#cmc-arc-${uid})`;
  const crossFill = isMono ? monoInk : isDark ? '#1D5280' : `url(#cmc-cross-${uid})`;
  const crossStroke = isDark ? '#66C6C2' : 'none';
  const sunFill = isMono ? monoCutout : isDark ? '#E6C878' : `url(#cmc-sun-${uid})`;
  const mtnMain = isMono ? monoInk : '#239E9C';
  const mtnLight = isMono ? monoInk : isDark ? '#85DDD9' : '#66C6C2';
  const goldBar = isMono ? monoCutout : isDark ? '#E6C878' : '#D9B96C';
  const stoneDark = isMono ? monoInk : '#123D67';
  const stoneLight = isMono ? monoInk : '#245B85';
  const stoneStroke = isMono ? monoCutout : isDark ? '#66C6C2' : '#F5F7F8';
  const rodHalo = isMono ? monoInk : isDark ? '#0C2947' : '#123D67';
  const rodColor = isMono ? monoCutout : '#FFFFFF';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 240 240"
      width={size}
      height={size}
      role="img"
      aria-label={title}
      className={cn('shrink-0 select-none', className)}
    >
      <title>{title}</title>
      {!isMono ? (
        <defs>
          <linearGradient
            id={`cmc-arc-${uid}`}
            x1="20"
            y1="40"
            x2="220"
            y2="210"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor={isDark ? '#85DDD9' : '#66C6C2'} />
            <stop offset="52%" stopColor={isDark ? '#66C6C2' : '#239E9C'} />
            <stop offset="100%" stopColor={isDark ? '#239E9C' : '#197F7E'} />
          </linearGradient>
          <linearGradient
            id={`cmc-cross-${uid}`}
            x1="120"
            y1="42"
            x2="120"
            y2="188"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#245B85" />
            <stop offset="55%" stopColor="#123D67" />
            <stop offset="100%" stopColor="#0D2F50" />
          </linearGradient>
          <radialGradient id={`cmc-sun-${uid}`} cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#F2DFAA" />
            <stop offset="58%" stopColor="#D9B96C" />
            <stop offset="100%" stopColor="#C49F4C" />
          </radialGradient>
        </defs>
      ) : null}

      {/* 1. Arco turquesa envolvente con forma de escudo */}
      <g id="cmc-shield-arc">
        <path
          d="M 44 58 C 28 84, 24 128, 38 164 C 52 198, 84 218, 120 226 C 156 218, 188 198, 202 164 C 216 128, 212 84, 196 58 C 192 52, 184 54, 186 62 C 198 92, 200 128, 188 158 C 176 187, 150 205, 120 212 C 90 205, 64 187, 52 158 C 40 128, 42 92, 54 62 C 56 54, 48 52, 44 58 Z"
          fill={arcStroke}
        />
        {!isCompact ? (
          <path
            d="M 55 50 C 74 30, 96 22, 120 22 C 144 22, 166 30, 185 50"
            fill="none"
            stroke={isMono ? monoInk : isDark ? '#85DDD9' : '#66C6C2'}
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity="0.82"
          />
        ) : null}
      </g>

      {/* 2. Cruz médica azul */}
      <g id="cmc-medical-cross">
        <path
          d="M 96 44 H 144 A 8 8 0 0 1 152 52 V 88 H 184 A 8 8 0 0 1 192 96 V 136 A 8 8 0 0 1 184 144 H 152 V 178 A 8 8 0 0 1 144 186 H 96 A 8 8 0 0 1 88 178 V 144 H 56 A 8 8 0 0 1 48 136 V 96 A 8 8 0 0 1 56 88 H 88 V 52 A 8 8 0 0 1 96 44 Z"
          fill={crossFill}
          stroke={crossStroke}
          strokeWidth={isDark ? 2 : 0}
        />
      </g>

      {/* 3. Sol dorado andino */}
      <g id="cmc-golden-sun">
        {!isCompact && !isMono ? (
          <g stroke={goldBar} strokeWidth="2.6" strokeLinecap="round" opacity="0.92">
            <line x1="120" y1="51" x2="120" y2="59" />
            <line x1="101" y1="56" x2="105" y2="63" />
            <line x1="139" y1="56" x2="135" y2="63" />
            <line x1="88" y1="68" x2="94" y2="73" />
            <line x1="152" y1="68" x2="146" y2="73" />
          </g>
        ) : null}
        <circle cx="120" cy="87" r="22" fill={sunFill} />
      </g>

      {/* 4. Montañas andinas turquesas */}
      <g id="cmc-andean-mountains">
        <path
          d="M 54 146 L 83 105 L 100 124 L 120 88 L 140 122 L 157 104 L 186 146 Z"
          fill={mtnMain}
          stroke={isMono ? monoCutout : 'none'}
          strokeWidth={isMono ? 2.4 : 0}
          strokeLinejoin="round"
        />
        {!isMono ? (
          <>
            <path d="M 120 88 L 132 118 L 120 113 L 109 121 Z" fill={mtnLight} />
            <path d="M 83 105 L 96 124 L 83 120 L 72 132 Z" fill={mtnLight} opacity="0.85" />
            <path d="M 157 104 L 171 128 L 157 120 L 146 126 Z" fill={mtnLight} opacity="0.85" />
            {!isCompact ? (
              <path d="M 120 88 L 126 101 L 120 98 L 114 101 Z" fill="#FFFFFF" opacity="0.9" />
            ) : null}
          </>
        ) : null}
      </g>

      {/* 5. Base de bloques de piedra inca */}
      <g id="cmc-inca-stone-base">
        <rect x="64" y="147" width="112" height="3.5" rx="1.6" fill={goldBar} />
        {isCompact ? (
          <path
            d="M 68 155 H 172 L 158 188 H 82 Z"
            fill={stoneDark}
            stroke={stoneStroke}
            strokeWidth="3"
          />
        ) : (
          <>
            <path
              d="M 66 154 L 99 154 L 97 169 L 69 169 Z"
              fill={stoneDark}
              stroke={stoneStroke}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M 101 154 L 139 154 L 141 169 L 99 169 Z"
              fill={stoneLight}
              stroke={stoneStroke}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M 141 154 L 174 154 L 171 169 L 143 169 Z"
              fill={stoneDark}
              stroke={stoneStroke}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M 73 171 L 107 171 L 105 186 L 80 186 Z"
              fill={stoneLight}
              stroke={stoneStroke}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M 109 171 L 131 171 L 130 186 L 110 186 Z"
              fill={stoneDark}
              stroke={stoneStroke}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M 133 171 L 167 171 L 160 186 L 135 186 Z"
              fill={stoneLight}
              stroke={stoneStroke}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M 92 188 L 148 188 L 138 200 L 102 200 Z"
              fill={stoneDark}
              stroke={stoneStroke}
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </>
        )}
      </g>

      {/* 6. Bastón médico con serpiente (Vara de Esculapio) */}
      <g id="cmc-asclepius">
        <path d="M 120 74 L 120 182" stroke={rodHalo} strokeWidth="8.5" strokeLinecap="round" />
        <path
          d="M 111 166 C 102 158, 134 150, 131 138 C 128 126, 105 123, 107 110 C 109 98, 133 96, 131 85 C 129 78, 121 77, 117 80"
          fill="none"
          stroke={rodHalo}
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path d="M 120 75 L 120 181" stroke={rodColor} strokeWidth="4.6" strokeLinecap="round" />
        <circle cx="120" cy="72" r="4.5" fill={goldBar} stroke={rodHalo} strokeWidth="1.4" />
        <path
          d="M 111 166 C 102 158, 134 150, 131 138 C 128 126, 105 123, 107 110 C 109 98, 133 96, 131 85 C 129 78, 121 77, 117 80"
          fill="none"
          stroke={rodColor}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        {!isCompact ? (
          <ellipse
            cx="115.5"
            cy="80.5"
            rx="3.4"
            ry="2.2"
            transform="rotate(-18 115.5 80.5)"
            fill={rodColor}
            stroke={rodHalo}
            strokeWidth="1"
          />
        ) : null}
      </g>
    </svg>
  );
}
