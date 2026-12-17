import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 2026-12-17: buscador de alumnos en Reportes → Sin asistencia. Filtra las filas ya cargadas con la
// misma regla que Renovaciones (renewals-search), en las dos listas (nuevos y resto).

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');
}

const reportes = read('../../pages/ReportesPage.vue');
const panel = reportes.slice(
  reportes.indexOf('<q-tab-panel name="inactivos">'),
  reportes.indexOf('</q-tab-panel>', reportes.indexOf('<q-tab-panel name="inactivos">'))
);

describe('Sin asistencia: buscador de alumnos', () => {
  it('el buscador está en el panel, antes de las dos listas', () => {
    const input = panel.indexOf('data-testid="sin-asistencia-buscar"');
    expect(input).toBeGreaterThanOrEqual(0);
    expect(panel).toMatch(/v-model="inactiveSearch"/);
    expect(input).toBeLessThan(panel.indexOf(':rows="inactiveNewRows"'));
    expect(input).toBeLessThan(panel.indexOf(':rows="inactiveRestRows"'));
  });

  it('las dos listas salen de las filas filtradas con filterRenewalsBySearch', () => {
    expect(reportes).toMatch(
      /import \{ filterRenewalsBySearch \} from 'src\/utils\/renewals-search';/
    );
    expect(reportes).toMatch(
      /inactiveSearchedRows = computed\(\(\) =>\s*filterRenewalsBySearch\(inactiveRows\.value, inactiveSearch\.value\)/
    );
    expect(reportes).toMatch(
      /inactiveNewRows = computed\(\(\) =>\s*inactiveSearchedRows\.value\.filter/
    );
    expect(reportes).toMatch(
      /inactiveRestRows = computed\(\(\) =>\s*inactiveSearchedRows\.value\.filter/
    );
  });

  it('con búsqueda, el texto de lista vacía lo dice', () => {
    expect(panel).toContain('Ningún alumno nuevo coincide con la búsqueda');
    expect(panel).toContain('Ningún socio coincide con la búsqueda');
  });

  it('el Excel no depende del buscador', () => {
    const exportFn = reportes.slice(reportes.indexOf('async function onExportInactive'));
    expect(exportFn.slice(0, exportFn.indexOf('\n}\n'))).not.toContain('inactiveSearch');
  });
});
