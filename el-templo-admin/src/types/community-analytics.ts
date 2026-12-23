/**
 * Espejo del contrato de `GET /admin/analytics/community/numbers` y `/community/people`
 * (fase 231). Calca `el-templo-api/src/modules/analytics/community-types.ts`: si cambia
 * allá, cambia acá. La pantalla no calcula nada: porcentajes, diferencias, ajustes y
 * marcas llegan hechos. Lo que no se mide es un `Unmeasured` con razón, nunca un 0.
 * Los nombres de las personas viven solo en `PeopleList`.
 */

export interface Ratio {
  numerator: number;
  denominator: number;
  /** Entero (D-25). `null` cuando el denominador es 0. */
  pct: number | null;
}

/** Tasa ya ajustada por franjas (D-07): `pct` entero y `pctExact` con un decimal. */
export interface AdjustedRate {
  numerator: number;
  denominator: number;
  pct: number;
  pctExact: number;
}

export interface StepValue {
  count: number;
  /** `null`: es la base de la cuenta. */
  ratio: Ratio | null;
}

export interface Unmeasured {
  measured: false;
  reason: string;
  since: string | null;
}

export type Measured<T> =
  | ({ measured: true; reason: null; since: null } & T)
  | (Unmeasured & { [K in keyof T]: null });

export interface Mark {
  code: 'sustained' | 'not_sustained' | 'few';
  label: string;
}

export interface Comparison {
  group: AdjustedRate;
  rest: AdjustedRate;
  /** Puntos, con un decimal, ya redondeada (D-25). */
  difference: number;
  /** Personas del grupo en franjas donde el otro lado no tiene a nadie (D-07). */
  excluded: number;
}

export interface Quincena {
  start: string;
  end: string;
  /** '7 al 20 de diciembre'. */
  label: string;
}

export interface Scope {
  branchId: number | null;
  branchName: string | null;
  country: 'AR' | 'ES' | null;
}

export interface CommunityNumbersHeader {
  quincena: Quincena;
  previous: Quincena;
  options: Quincena[];
  scope: Scope;
  currentStateNote: string;
}

export type GroupKey = 'gives' | 'watches' | 'app_only' | 'no_app';

export interface GroupsBlock {
  attended: { current: number; previous: number };
  items: {
    key: GroupKey;
    label: string;
    definition: string;
    listKey: string;
    current: Ratio;
    previous: Ratio;
  }[];
}

export interface MovementBlock {
  moved: Ratio;
  rows: {
    key: GroupKey;
    label: string;
    total: number;
    cells: { key: GroupKey; label: string; count: number; listKey: string }[];
  }[];
}

export interface TraitsBlock {
  gives: { current: number; previous: number };
  watches: { current: number; previous: number };
  rows: {
    key: string;
    label: string;
    current: Comparison;
    previous: Comparison;
    mark: Mark;
  }[];
}

export interface NearBlock {
  rows: {
    key: 'accepted' | 'unanswered' | 'watchers' | 'declined';
    label: string;
    definition: string;
    aside: boolean;
    listKey: string;
    current: number;
    previous: number;
  }[];
}

export interface ComebackBlock {
  rows: ({ key: string; label: string } & Measured<{
    current: Ratio;
    previous: Ratio;
    dropped: Ratio;
  }>)[];
}

export interface GiftFunnelBlock {
  previousGave: Ratio;
  steps: ({
    key: 'attended' | 'has_app' | 'opened_app' | 'gift_sheet' | 'gave';
    label: string;
    worst: boolean;
    lost: number | null;
  } & Measured<{
    all: StepValue;
    qr: StepValue;
    manual: StepValue;
    wellhub: StepValue;
  }>)[];
}

export interface ListFunnelBlock {
  steps: {
    key: 'attended' | 'has_app' | 'opened_app' | 'opened_list';
    label: string;
    worst: boolean;
    lost: number | null;
    current: StepValue;
    previous: StepValue;
  }[];
}

export interface ShareFunnelBlock {
  since: string;
  rows: {
    key: string;
    label: string;
    steps: ({ key: 'saw' | 'opened' | 'shared'; label: string } & Measured<{
      value: StepValue;
    }>)[];
  }[];
}

export interface EncuentrosBlock {
  rows: {
    key: string;
    title: string;
    date: string;
    notNotified: number | null;
    steps: ({
      key: 'notified' | 'read' | 'viewed' | 'signed' | 'listed' | 'attended';
      label: string;
    } & Measured<{ value: StepValue }>)[];
  }[];
}

export interface CutPeriod {
  total: number;
  gives: Ratio;
  watches: Ratio;
  appOnly: Ratio;
  comparison: Comparison | null;
}

export interface CutsBlock {
  dimensions: {
    key: 'branch' | 'tenure' | 'plan' | 'platform';
    label: string;
    note: string | null;
    rows: {
      key: string;
      label: string;
      listKey: string;
      few: boolean;
      current: CutPeriod;
      previous: CutPeriod;
      mark: Mark;
    }[];
  }[];
}

export interface PeopleList {
  listKey: string;
  title: string;
  subtitle: string;
  total: number;
  people: {
    userId: number;
    name: string;
    branchName: string;
    attendances: number;
    reason: string;
  }[];
}

/**
 * Respuesta completa. Arranca con el encabezado y cada plan le suma su bloque
 * (`groups`, `movement`, `traits`, `near`, `comeback`, `giftFunnel`,
 * `listFunnel`, `shareFunnel`, `encuentros` y `cuts`).
 */
export interface CommunityNumbers extends CommunityNumbersHeader {
  groups: GroupsBlock;
  movement: MovementBlock;
  traits: TraitsBlock;
  near: NearBlock;
  comeback: ComebackBlock;
  giftFunnel: GiftFunnelBlock;
  listFunnel: ListFunnelBlock;
  shareFunnel: ShareFunnelBlock;
  encuentros: EncuentrosBlock;
  cuts: CutsBlock;
}

/** Filtros de la pantalla. El país viaja solo si viene definido (el dueño lo elige). */
export interface CommunityFilters {
  branchId?: number;
  country?: 'AR' | 'ES';
  /** Primer día (YYYY-MM-DD) de una de `options`; sin valor, la última cerrada. */
  quincena?: string;
}
