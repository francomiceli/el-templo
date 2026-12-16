// Fase 228, plan 09 (REQ-14; P-04, T-13; T-228-09-06) — los dos crons que miraban solo la marca
// vieja (`onboarding_completed_at`) ahora miran marca vieja O marca nueva (`camino2_entered_at`).
//
// Molde: test/entrada/puertas-de-entrada.test.ts › «Crons que miran la marca» (ese archivo sigue
// fijando que quien no tiene ninguna marca queda afuera).
//
// Casos:
//   (1) energía matinal: recibe el alumno con la marca vieja y el de la marca nueva; no el de una
//       fila sin marcas ni el que no tiene fila (elegibles: 2).
//   (2) recálculo de segmentos: fija `segment_updated_at` a los dos con marca; la fila sin marcas
//       queda en null y el que no tiene fila sigue sin fila.
//   (3) un alumno con las DOS marcas cuenta una sola vez en los dos crons.
//
// COMO CORRERLO
// -------------
//   ./node_modules/.bin/vitest run test/camino/camino-crons.test.ts --hookTimeout=480000

process.env.DRY_RUN = "true";

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { NotificationService } from "../../src/modules/notifications/service";
import {
  runBatchSegmentRecalculation,
  runMorningEnergyForTenantTz,
} from "../../src/jobs/notification-cron";

const CTX = { tenantId: TENANT_TEMPLO };

describe("Crons con la marca del camino nuevo", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  // ─── helpers ──────────────────────────────────────────────────────────────

  /** Cuatro alumnos: marca vieja, marca nueva, fila sin marcas y sin fila. */
  async function sembrarCuatro() {
    const vieja = await createTestMember(app, { branchId: 1 });
    const nueva = await createTestMember(app, { branchId: 1 });
    const filaSinMarcas = await createTestMember(app, { branchId: 1 });
    const sinFila = await createTestMember(app, { branchId: 1 });
    await app.db.insert(schema.memberProfiles).values({
      tenantId: CTX.tenantId,
      userId: vieja.id,
      onboardingCompletedAt: new Date(),
    });
    await app.db.insert(schema.memberProfiles).values({
      tenantId: CTX.tenantId,
      userId: nueva.id,
      camino2EnteredAt: new Date(),
    });
    await app.db.insert(schema.memberProfiles).values({
      tenantId: CTX.tenantId,
      userId: filaSinMarcas.id,
    });
    return { vieja, nueva, filaSinMarcas, sinFila };
  }

  async function darTokenDeDispositivo(userIds: number[]): Promise<void> {
    for (const id of userIds) {
      await app.db.insert(schema.deviceTokens).values({
        tenantId: CTX.tenantId,
        userId: id,
        token: `tok-camino-${id}-${Math.random().toString(36).slice(2)}`,
        platform: "android",
      });
    }
  }

  async function zonaDeLaSede(): Promise<string> {
    const [sede] = await app.db
      .select({ timezone: schema.branches.timezone })
      .from(schema.branches)
      .where(eq(schema.branches.id, 1))
      .limit(1);
    return sede.timezone;
  }

  /** A quién se le encoló la energía matinal. */
  async function destinatariosDeLaEnergia(): Promise<number[]> {
    const filas = await app.db
      .select({ userId: schema.pendingNotifications.userId })
      .from(schema.pendingNotifications)
      .innerJoin(
        schema.notificationTemplates,
        eq(
          schema.pendingNotifications.templateId,
          schema.notificationTemplates.id,
        ),
      )
      .where(
        and(
          eq(schema.pendingNotifications.tenantId, CTX.tenantId),
          eq(schema.notificationTemplates.templateKey, "morning_energy"),
        ),
      );
    return filas.map((f) => f.userId);
  }

  async function perfil(userId: number) {
    return app.db
      .select({ segmentUpdatedAt: schema.memberProfiles.segmentUpdatedAt })
      .from(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, CTX),
          eq(schema.memberProfiles.userId, userId),
        ),
      );
  }

  // ─── casos ────────────────────────────────────────────────────────────────

  it("(1) la energía matinal llega al de la marca vieja y al de la marca nueva, a nadie más", async () => {
    await new NotificationService(app.db, app.log).seedTemplates(CTX);
    const { vieja, nueva, filaSinMarcas, sinFila } = await sembrarCuatro();
    await darTokenDeDispositivo([
      vieja.id,
      nueva.id,
      filaSinMarcas.id,
      sinFila.id,
    ]);

    const result = await runMorningEnergyForTenantTz(
      app.db,
      CTX,
      await zonaDeLaSede(),
    );

    expect(result.eligible).toBe(2);
    expect(result.queued).toBe(2);
    const destinatarios = await destinatariosDeLaEnergia();
    expect(destinatarios).toContain(vieja.id);
    expect(destinatarios).toContain(nueva.id);
    expect(destinatarios).not.toContain(filaSinMarcas.id);
    expect(destinatarios).not.toContain(sinFila.id);
  });

  it("(2) el recálculo de segmentos toca al de la marca vieja y al de la nueva, no a la fila sin marcas", async () => {
    await new NotificationService(app.db, app.log).seedTemplates(CTX);
    const { vieja, nueva, filaSinMarcas, sinFila } = await sembrarCuatro();
    expect((await perfil(vieja.id))[0].segmentUpdatedAt).toBeNull();
    expect((await perfil(nueva.id))[0].segmentUpdatedAt).toBeNull();

    await runBatchSegmentRecalculation(app.db);

    expect((await perfil(vieja.id))[0].segmentUpdatedAt).not.toBeNull();
    expect((await perfil(nueva.id))[0].segmentUpdatedAt).not.toBeNull();
    expect((await perfil(filaSinMarcas.id))[0].segmentUpdatedAt).toBeNull();
    expect(await perfil(sinFila.id)).toHaveLength(0);
  });

  it("(3) un alumno con las dos marcas cuenta una sola vez en los dos crons", async () => {
    await new NotificationService(app.db, app.log).seedTemplates(CTX);
    const ambas = await createTestMember(app, { branchId: 1 });
    await app.db.insert(schema.memberProfiles).values({
      tenantId: CTX.tenantId,
      userId: ambas.id,
      onboardingCompletedAt: new Date(),
      camino2EnteredAt: new Date(),
    });
    await darTokenDeDispositivo([ambas.id]);

    const result = await runMorningEnergyForTenantTz(
      app.db,
      CTX,
      await zonaDeLaSede(),
    );
    expect(result.eligible).toBe(1);
    expect(result.queued).toBe(1);
    const destinatarios = await destinatariosDeLaEnergia();
    expect(destinatarios.filter((id) => id === ambas.id)).toHaveLength(1);

    await runBatchSegmentRecalculation(app.db);
    expect(await perfil(ambas.id)).toHaveLength(1);
    expect((await perfil(ambas.id))[0].segmentUpdatedAt).not.toBeNull();
  });
});
