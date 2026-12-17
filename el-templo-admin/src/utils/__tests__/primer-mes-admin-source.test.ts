import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');
}

const alumno = read('../../pages/AlumnoDetailPage.vue');
const reportes = read('../../pages/ReportesPage.vue');
const memberTypes = read('../../types/member.ts');
const reportTypes = read('../../types/report.ts');

describe('ficha del alumno: Objetivo (REQ-13)', () => {
  it('muestra «Objetivo:» solo si hay etiqueta', () => {
    expect(alumno).toContain('data-testid="ficha-objetivo"');
    expect(alumno).toContain('Objetivo:');
    expect(alumno).toMatch(/v-if="caminoGoalText"[^>]*data-testid="ficha-objetivo"/);
  });

  it('usa caminoGoalLabel de primer-mes-labels sobre memberProfile.caminoGoal', () => {
    expect(alumno).toMatch(/import \{ caminoGoalLabel \} from 'src\/utils\/primer-mes-labels';/);
    expect(alumno).toMatch(/caminoGoalLabel\(memberProfile\.value\?\.caminoGoal\)/);
  });

  it('el renglón va después de la fila de insignias y no la modifica (P-08)', () => {
    const avatar = alumno.indexOf('AVATAR_LABELS[memberProfile.avatarType]');
    const objetivo = alumno.indexOf('data-testid="ficha-objetivo"');
    expect(avatar).toBeGreaterThan(-1);
    expect(objetivo).toBeGreaterThan(avatar);
  });

  it('la insignia de avatar sigue igual (una sola vez, con su tooltip)', () => {
    expect(alumno.split('AVATAR_LABELS[memberProfile.avatarType]').length - 1).toBe(1);
    expect(alumno).toContain(
      ':label="AVATAR_LABELS[memberProfile.avatarType] ?? memberProfile.avatarType"'
    );
    expect(alumno).toContain('Categoría: {{ memberProfile.avatarType }}');
  });

  it('sin v-html con el dato (la clave desconocida va escapada)', () => {
    expect(alumno).not.toMatch(/v-html="[^"]*caminoGoal/);
  });

  it('no hay pantalla de encendido del primer mes (F-04)', () => {
    expect(alumno).not.toMatch(/primerMes|primer_mes|camino_enabled/i);
  });
});

describe('Reportes -> Sin asistencia: ¿Qué no te funcionó? (REQ-13)', () => {
  const start = reportes.indexOf('const inactiveColumns');
  const end = reportes.indexOf('async function fetchInactiveData');
  const block = reportes.slice(start, end);

  it('encuentra el bloque de columnas', () => {
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
  });

  it('tiene la columna painPoint con su etiqueta y painPointLabel en el format', () => {
    expect(block).toContain("name: 'painPoint'");
    expect(block).toContain("label: '¿Qué no te funcionó?'");
    expect(block).toContain("field: 'painPoint'");
    expect(block).toMatch(/format: \(val: string \| null \| undefined\) => painPointLabel\(val\)/);
    expect(reportes).toMatch(/import \{ painPointLabel \} from 'src\/utils\/primer-mes-labels';/);
  });

  it('va después de «Días sin venir» y antes de «Telefono»', () => {
    const days = block.indexOf("name: 'daysSinceCheckIn'");
    const pain = block.indexOf("name: 'painPoint'");
    const phone = block.indexOf("name: 'phone'");
    expect(days).toBeGreaterThan(-1);
    expect(pain).toBeGreaterThan(days);
    expect(phone).toBeGreaterThan(pain);
  });

  it('las columnas existentes siguen, en su orden', () => {
    const names = [
      'memberName',
      'planName',
      'lastCheckIn',
      'daysSinceCheckIn',
      'painPoint',
      'phone',
      'mensajes',
      // 2026-12-17 (f9b685b7b): «Acciones» (link a WhatsApp) salió; entró «Observación».
      'observacion',
    ];
    const positions = names.map((n) => block.indexOf(`name: '${n}'`));
    positions.forEach((p) => expect(p).toBeGreaterThan(-1));
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('el link del nombre sigue (desde el 16-12 vive en la tabla compartida de las dos listas)', () => {
    const table = read('../../components/seguimiento/SinAsistenciaTable.vue');
    expect(table).toContain('data-testid="sin-asistencia-nombre"');
    expect(reportes).toContain('<SinAsistenciaTable');
  });

  it('no cambia la exportación ni la API del reporte', () => {
    expect(reportes).not.toMatch(/painPoint[^\n]*(export|xlsx)/i);
    expect(read('../../composables/useReportsApi.ts')).not.toContain('painPoint');
  });

  it('sin v-html con el dato', () => {
    expect(reportes).not.toMatch(/v-html="[^"]*painPoint/);
  });
});

describe('tipos', () => {
  it('MemberProfile tiene caminoGoal opcional y nullable', () => {
    const idx = memberTypes.indexOf('export interface MemberProfile');
    expect(idx).toBeGreaterThan(-1);
    expect(memberTypes.slice(idx)).toMatch(/caminoGoal\?: string \| null;/);
  });

  it('InactiveReportRow tiene painPoint opcional y nullable', () => {
    const idx = reportTypes.indexOf('export interface InactiveReportRow');
    expect(idx).toBeGreaterThan(-1);
    const body = reportTypes.slice(idx, reportTypes.indexOf('}', idx));
    expect(body).toMatch(/painPoint\?: string \| null;/);
  });
});
