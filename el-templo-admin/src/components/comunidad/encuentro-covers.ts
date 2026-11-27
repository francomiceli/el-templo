/**
 * Fase 219 (D-23): los dibujos de portada de la casa, copia EXACTA de los de la app
 * (el-templo-app/src/constants/encuentro-covers.ts). Cada dibujo es un SVG completo de 360x212 que se
 * muestra como data URI en un <img> (nunca inyectado como HTML).
 *
 * El bloque entre las marcas espejo es idéntico en la app: si se toca acá, se toca allá. El test
 * el-templo-api/test/unit/encuentro-covers-sync.test.ts lo verifica.
 */

// espejo:inicio (copia idéntica de el-templo-app/src/constants/encuentro-covers.ts)
export const ENCUENTRO_COVER_KEYS = ['luces', 'sierra', 'playa', 'templo'] as const;

export type EncuentroCoverKey = (typeof ENCUENTRO_COVER_KEYS)[number];

export interface EncuentroCoverDrawing {
  label: string;
  /** Color de fondo del dibujo (sirve de relleno mientras carga). */
  background: string;
  svg: string;
}

export const DEFAULT_COVER_KEY: EncuentroCoverKey = 'luces';

export const ENCUENTRO_COVERS: Record<EncuentroCoverKey, EncuentroCoverDrawing> = {
  luces: {
    label: 'Luces',
    background: '#2c2318',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 212" preserveAspectRatio="xMidYMid slice"><rect width="360" height="212" fill="#2c2318"/><g fill="none" stroke="#7d5d42" stroke-width="2"><path d="M-10 40 Q85 120 180 60 T370 50"/><path d="M-10 120 Q85 200 180 140 T370 130"/></g><g fill="#f2ede5"><circle cx="37" cy="79" r="7"/><circle cx="132" cy="89" r="7"/><circle cx="227" cy="45" r="7"/><circle cx="322" cy="40" r="7"/><circle cx="85" cy="173" r="7"/><circle cx="275" cy="107" r="7"/></g><g fill="#e0a27a"><circle cx="85" cy="93" r="7"/><circle cx="180" cy="68" r="7"/><circle cx="275" cy="36" r="7"/><circle cx="37" cy="159" r="7"/><circle cx="132" cy="169" r="7"/><circle cx="227" cy="125" r="7"/><circle cx="322" cy="120" r="7"/></g></svg>',
  },
  sierra: {
    label: 'Sierra',
    background: '#f3ede4',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 212" preserveAspectRatio="xMidYMid slice"><rect width="360" height="212" fill="#f3ede4"/><polygon points="0,150 60,90 110,130 170,70 240,140 300,95 360,140 360,212 0,212" fill="#7d5d42"/><polygon points="0,175 80,120 150,165 230,115 310,170 360,150 360,212 0,212" fill="#96593a"/><polygon points="0,200 90,160 180,195 270,155 360,190 360,212 0,212" fill="#3f6a47"/></svg>',
  },
  playa: {
    label: 'Playa',
    background: '#e3c9a8',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 212" preserveAspectRatio="xMidYMid slice"><rect width="360" height="212" fill="#e3c9a8"/><circle cx="250" cy="96" r="34" fill="#f2ede5"/><rect y="118" width="360" height="94" fill="#c98a5e"/><path d="M0 150 Q45 140 90 150 T180 150 T270 150 T360 150 V212 H0 Z" fill="#a35f3c"/><path d="M0 184 Q90 164 180 180 T360 176 V212 H0 Z" fill="#e5dbcd"/></svg>',
  },
  templo: {
    label: 'Templo',
    background: '#2c2318',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 212" preserveAspectRatio="xMidYMid slice"><rect width="360" height="212" fill="#2c2318"/><g fill="#ffffff" opacity="0.12"><polygon points="90,92 180,44 270,92"/><rect x="96" y="94" width="168" height="10"/><rect x="100" y="106" width="16" height="58"/><rect x="128" y="106" width="16" height="58"/><rect x="156" y="106" width="16" height="58"/><rect x="188" y="106" width="16" height="58"/><rect x="216" y="106" width="16" height="58"/><rect x="244" y="106" width="16" height="58"/><rect x="88" y="164" width="184" height="8"/><rect x="80" y="172" width="200" height="8"/></g></svg>',
  },
};
// espejo:fin
