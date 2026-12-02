// Module: aura — puestos del Olimpo (fase 221, funciones puras)
/**
 * Reparte los puestos de una tabla del Olimpo. Sin efectos, sin fechas, sin
 * nombres: solo ids y números (los nombres se agregan después y solo para las
 * filas que se muestran).
 *
 * Reglas:
 * - D-04: quien tiene 0 o menos no figura, no cuenta para el puesto de nadie y no
 *   tiene puesto propio.
 * - D-06 / D-07: los empatados comparten puesto y la numeración salta como en el
 *   deporte (1, 1, 3).
 * - D-08: dentro de un mismo puesto el orden en pantalla es estable y no
 *   significa nada.
 * - D-14: la lista tiene como máximo `size` filas (10).
 * - D-14b / DP-6: cuando un empate no cabe entero, entra primero quien llegó
 *   antes a esa Aura (`lastAt`, después `lastId`, después `userId`). Es el mismo
 *   orden que decide el orden en pantalla dentro de un puesto: así lo que se ve
 *   es lo que explica la línea "y N más con X de Aura".
 * - D-15: el puesto propio se calcula sobre la lista completa, no sobre el
 *   recorte: se ve aunque no esté entre los 10.
 * - Sketch 048: `me.above` es el puesto distinto inmediatamente superior al
 *   propio (solo puesto y Aura, nunca quién es): con eso la portada dice "estás
 *   a X de Aura" aunque ese puesto no esté entre los 10 que se muestran.
 */

export interface OlimpoEntry {
  userId: number;
  /** Suma de la semana. */
  aura: number;
  /** ms del último movimiento contado. */
  lastAt: number;
  /** Id del último movimiento contado. */
  lastId: number;
}

export interface OlimpoRankedRow {
  userId: number;
  aura: number;
  /** Como en el deporte: 1, 1, 3. */
  rank: number;
  /** Alguien más tiene su misma Aura (se vea o no). */
  shared: boolean;
  /** Mismo puesto que la fila de arriba. */
  repeat: boolean;
}

export interface OlimpoBoard {
  /** Como máximo `size`. */
  rows: OlimpoRankedRow[];
  /** "y N más con X de Aura". */
  cut: { more: number; aura: number } | null;
  /** null = sin puesto. */
  me: {
    rank: number;
    aura: number;
    tiedWith: number;
    /** Puesto distinto inmediatamente superior; null si va primero. */
    above: { rank: number; aura: number } | null;
  } | null;
}

interface RankedEntry {
  userId: number;
  aura: number;
  rank: number;
  /** Cuántos más tienen su misma Aura. */
  tiedWith: number;
}

/** Descarta `aura <= 0`, ordena y numera. Única fuente de verdad de los puestos. */
function rankAll(entries: readonly OlimpoEntry[]): RankedEntry[] {
  const sorted = entries
    .filter((e) => e.aura > 0)
    .sort(
      (a, b) =>
        b.aura - a.aura ||
        a.lastAt - b.lastAt ||
        a.lastId - b.lastId ||
        a.userId - b.userId,
    );

  const countByAura = new Map<number, number>();
  for (const e of sorted) {
    countByAura.set(e.aura, (countByAura.get(e.aura) ?? 0) + 1);
  }

  const ranked: RankedEntry[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    const prev = ranked[i - 1];
    // Al ir ordenado de mayor a menor, quien tiene la misma Aura que el anterior
    // comparte su puesto; si no, el puesto es la posición (1 + los que tienen más).
    const rank = prev && prev.aura === e.aura ? prev.rank : i + 1;
    ranked.push({
      userId: e.userId,
      aura: e.aura,
      rank,
      tiedWith: (countByAura.get(e.aura) ?? 1) - 1,
    });
  }
  return ranked;
}

export function rankOlimpo(
  entries: readonly OlimpoEntry[],
  opts: { size: number; meUserId: number | null },
): OlimpoBoard {
  const ranked = rankAll(entries);
  const visible = ranked.slice(0, opts.size);

  const rows: OlimpoRankedRow[] = visible.map((r, i) => ({
    userId: r.userId,
    aura: r.aura,
    rank: r.rank,
    shared: r.tiedWith > 0,
    repeat: i > 0 && visible[i - 1].rank === r.rank,
  }));

  // Corte: solo si la lista quedó llena y afuera quedó alguien con la MISMA Aura
  // que la última fila (quien tiene menos Aura no es un empate cortado).
  let cut: OlimpoBoard["cut"] = null;
  if (visible.length === opts.size && visible.length > 0) {
    const lastAura = visible[visible.length - 1].aura;
    const more = ranked
      .slice(opts.size)
      .filter((r) => r.aura === lastAura).length;
    if (more > 0) cut = { more, aura: lastAura };
  }

  const mine =
    opts.meUserId === null
      ? undefined
      : ranked.find((r) => r.userId === opts.meUserId);
  let me: OlimpoBoard["me"] = null;
  if (mine) {
    // `ranked` va de mayor a menor Aura: el último con puesto menor al propio es
    // el del puesto distinto inmediatamente superior.
    let above: { rank: number; aura: number } | null = null;
    for (const r of ranked) {
      if (r.rank >= mine.rank) break;
      above = { rank: r.rank, aura: r.aura };
    }
    me = {
      rank: mine.rank,
      aura: mine.aura,
      tiedWith: mine.tiedWith,
      above,
    };
  }

  return { rows, cut, me };
}

/** Todos los que comparten un puesto del 1 al `maxRank` (Propuesta 13). */
export function olimpoTopRanks(
  entries: readonly OlimpoEntry[],
  maxRank: number,
): Array<{ userId: number; rank: number; aura: number }> {
  return rankAll(entries)
    .filter((r) => r.rank <= maxRank)
    .map((r) => ({ userId: r.userId, rank: r.rank, aura: r.aura }));
}
