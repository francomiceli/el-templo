<template>
  <q-page class="q-pa-md">
    <!-- ================================================================== -->
    <!-- Page Header -->
    <!-- ================================================================== -->
    <div class="text-h5 q-mb-md">Partners</div>

    <!-- ================================================================== -->
    <!-- Global Filters: Country (owner only) + Branch (calcado ReportesPage) -->
    <!-- ================================================================== -->
    <div v-if="activeTab !== 'patrocinadores'" class="row items-center q-gutter-sm q-mb-md">
      <div v-if="isOwner" class="col-auto" style="min-width: 180px">
        <q-select
          v-model="selectedCountry"
          :options="countryOptions"
          label="Pais"
          dense
          outlined
          emit-value
          map-options
          @update:model-value="onCountryChange"
        />
      </div>
      <div class="col-12 col-sm-3">
        <q-select
          v-model="selectedBranchId"
          :options="branchOptions"
          :display-value="selectedBranchLabel"
          label="Sucursal"
          dense
          outlined
          emit-value
          map-options
          :loading="loadingBranches"
          @update:model-value="onBranchChange"
        />
      </div>
    </div>

    <!-- ================================================================== -->
    <!-- Tabs: Partners, Conversiones, Liquidación -->
    <!-- ================================================================== -->
    <q-tabs
      v-model="activeTab"
      dense
      align="left"
      class="q-mb-md"
      active-color="primary"
      indicator-color="primary"
    >
      <q-tab name="partners" label="Partners" />
      <q-tab name="conversiones" label="Conversiones" />
      <q-tab name="liquidacion" label="Liquidación" />
      <q-tab v-if="canManageSponsors" name="patrocinadores" label="Patrocinadores" />
    </q-tabs>

    <q-tab-panels v-model="activeTab" animated>
      <q-tab-panel name="partners">
        <div class="row items-center q-mb-md">
          <div class="col" />
          <q-btn icon="add" label="Nuevo partner" color="primary" @click="openCreateDialog" />
        </div>

        <q-table
          :rows="filteredPartners"
          :columns="partnerColumns"
          row-key="id"
          :loading="partnersApi.loading.value"
          :pagination="{ rowsPerPage: 50 }"
          :rows-per-page-options="[20, 50, 100]"
          flat
          bordered
        >
          <!-- Beneficio column -->
          <template #body-cell-beneficio="props">
            <q-td :props="props">
              {{ benefitLabel(props.row) }}
            </q-td>
          </template>

          <!-- Comisión column -->
          <template #body-cell-comision="props">
            <q-td :props="props">
              {{ commissionLabel(props.row) }}
            </q-td>
          </template>

          <!-- Vínculos column -->
          <template #body-cell-vinculos="props">
            <q-td :props="props">
              {{ props.row.vinculosQualified }}/{{ props.row.vinculosTotal }}
            </q-td>
          </template>

          <!-- Comisiones pendientes column -->
          <template #body-cell-comisionesPendientes="props">
            <q-td :props="props">
              <template v-if="props.row.comisionesPendientes > 0">
                {{ props.row.comisionesPendientes }} ({{
                  formatPrice(props.row.montoPendiente, props.row.currency)
                }})
              </template>
              <span v-else class="text-grey-5">—</span>
            </q-td>
          </template>

          <!-- Estado column -->
          <template #body-cell-estado="props">
            <q-td :props="props">
              <q-badge
                :color="props.row.isActive ? 'positive' : 'grey'"
                :label="props.row.isActive ? 'Activo' : 'Inactivo'"
              />
            </q-td>
          </template>

          <!-- Actions column -->
          <template #body-cell-acciones="props">
            <q-td :props="props">
              <q-btn
                flat
                dense
                round
                icon="edit"
                color="primary"
                @click="openEditDialog(props.row)"
              >
                <q-tooltip>Editar</q-tooltip>
              </q-btn>
              <q-btn
                flat
                dense
                round
                icon="qr_code"
                color="primary"
                @click="openQrDialog(props.row)"
              >
                <q-tooltip>QR</q-tooltip>
              </q-btn>
              <q-btn
                v-if="canManageSponsors"
                flat
                dense
                round
                icon="add_card"
                color="primary"
                @click="createSponsorFromPartner(props.row)"
              >
                <q-tooltip>Crear card para Mi Templo</q-tooltip>
              </q-btn>
            </q-td>
          </template>
        </q-table>

        <PartnerFormDialog
          v-model="showFormDialog"
          :partner="editingPartner"
          @saved="onPartnerSaved"
        />
        <PartnerQrDialog v-model="showQrDialog" :partner="qrPartner" />
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Tab: Conversiones (D-20) + Beneficios sin conversión (D-08) -->
      <!-- ================================================================ -->
      <q-tab-panel name="conversiones">
        <PartnerConversionsTable />

        <div class="text-h6 q-mt-lg q-mb-xs">Beneficios sin conversión</div>
        <div class="text-caption text-grey-7 q-mb-md">
          Socios que canjearon un beneficio de partner y no convirtieron — para seguimiento manual
          de la sede (llamada, WhatsApp). No forma parte del embudo de leads.
        </div>

        <q-table
          :rows="benefitsWithoutConversion"
          :columns="benefitsWithoutConversionColumns"
          row-key="linkId"
          :loading="loadingBenefitsWithoutConversion"
          :pagination="{ rowsPerPage: 50 }"
          :rows-per-page-options="[20, 50, 100]"
          flat
          bordered
        >
          <template #no-data>
            <div class="full-width text-center text-grey-7 q-pa-md">
              No hay beneficios sin conversión.
            </div>
          </template>

          <template #body-cell-phone="props">
            <q-td :props="props">
              <a
                v-if="props.row.referredPhone"
                :href="whatsappUrl(props.row.referredPhone)"
                target="_blank"
                rel="noopener"
                class="text-primary no-underline"
              >
                {{ props.row.referredPhone }}
              </a>
              <span v-else class="text-grey-5">—</span>
            </q-td>
          </template>

          <template #body-cell-motivo="props">
            <q-td :props="props"> {{ motivoLabel(props.row.motivo) }} </q-td>
          </template>

          <template #body-cell-fecha="props">
            <q-td :props="props"> {{ formatDateEs(props.row.fechaRelevante) }} </q-td>
          </template>
        </q-table>
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Tab: Liquidación (D-16) -->
      <!-- ================================================================ -->
      <q-tab-panel name="liquidacion">
        <div class="text-caption text-grey-7 q-mb-md">
          Un clic marca todas las comisiones pendientes de un partner como liquidadas, en un acto.
          No mueve plata: registra que el pago al comercio ya se hizo fuera del sistema.
        </div>

        <q-table
          :rows="partnersWithPendingCommissions"
          :columns="liquidacionColumns"
          row-key="id"
          :loading="partnersApi.loading.value"
          :pagination="{ rowsPerPage: 50 }"
          :rows-per-page-options="[20, 50, 100]"
          flat
          bordered
        >
          <template #no-data>
            <div class="full-width text-center text-grey-7 q-pa-md">
              No hay comisiones pendientes de liquidar.
            </div>
          </template>

          <template #body-cell-total="props">
            <q-td :props="props">
              {{ formatPrice(props.row.montoPendiente, props.row.currency) }}
            </q-td>
          </template>

          <template #body-cell-acciones="props">
            <q-td :props="props">
              <q-btn
                color="primary"
                label="Liquidar"
                icon="task_alt"
                unelevated
                dense
                @click="openSettleDialog(props.row)"
              />
            </q-td>
          </template>
        </q-table>

        <PartnerSettleDialog
          v-model="showSettleDialog"
          :partner="settlingPartner"
          @settled="onSettled"
        />
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Tab: Patrocinadores (D-26) — marcas de Mi Templo, NO partners (D-17) -->
      <!-- ================================================================ -->
      <q-tab-panel v-if="canManageSponsors" name="patrocinadores">
        <SponsorsTab :prefill="sponsorPrefill" @prefill-consumed="sponsorPrefill = null" />
      </q-tab-panel>
    </q-tab-panels>
  </q-page>
</template>

<script setup lang="ts">
// deploy: 1.13.0 (Compartir, Mi semana, Comunidad) a staging, redeploy tras CI rojo por una sede ES sin huso que dejaba otro test en community-groups (paths-filter, 2026-12-23)
// deploy: Bajas en reportes (f9b685b7b) + compartir, redeploy tras CI rojo del test de puertas de entrada que caía en domingo (paths-filter, 2026-12-17)
// deploy: compartir logros (1.10.2), tercer redeploy tras CI rojo por el cupo de invitaciones que quedaba en 1 entre tests (paths-filter, 2026-12-14)
// deploy: compartir logros (1.10.2), segundo redeploy tras CI rojo de admin-access.test en staging (paths-filter, 2026-12-14)
// deploy: compartir logros + resumen del año + hazañas (1.10.2), redeploy tras CI rojo de tests de share en staging (paths-filter, 2026-12-14)
// deploy: columna "Días de membresía" en Deudas, redeploy tras CI rojo por el orden de columnas del Excel en un test (paths-filter, 2026-12-11)
// deploy: hotfix doble reserva + "Sin novedades" editable, redeploy tras CI rojo por el manifiesto de tenancy (paths-filter, 2026-12-07)
// deploy: release 222 + 222.1 + enlace en lugar de Voy (1.10.0), redeploy tras CI rojo en master por la semana de Auckland en gifts-by-coach (paths-filter, 2026-12-06)
// deploy: modo de pago en Deudas + nota de ejercicio, redeploy tras CI rojo por un test de tenancy (paths-filter, 2026-12-03)
// deploy: Egresos + Resultado por sede + Excel de recategorizaciones, redeploy tras CI rojo de egresos-identidades (paths-filter, 2026-11-13)
// deploy: forzar build del admin tras el CI rojo del hotfix de renovación fin de mes (tests de prorrateo, paths-filter, 2026-10-30)
// deploy: fase 213 estiramiento, redeploy tras CI rojo por 3 tests del API (paths-filter, 2026-11-12)
// deploy: hotfixes SP Perdida + lista de espera en Horarios, redeploy tras CI rojo por tenancy en tests (paths-filter, 2026-11-24)
// deploy: push conjunto 11-25 (Aura por actividad + cambio de plan con deuda), redeploy tras CI rojo por tenancy en el test de la 0359, 2 intentos (paths-filter, 2026-11-25)
// deploy: Comunidad 2 (218-221) a staging, redeploy tras CI rojo por tenancy en el test de la 0363 (paths-filter, 2026-12-02)
// deploy: Comunidad 2 a staging, 2º intento tras CI rojo por 2 tests (zona de España en admin-create, UUID con "42-" en avatares) (paths-filter, 2026-12-02)
// deploy: fase 228 (primer mes) a staging, el push 3253a6cd4 no llego a desplegar porque GitHub no pudo bajar MySQL de Docker Hub (paths-filter, 2026-12-16)
// deploy: fase 228 a staging, 3er intento: MySQL de los tests desde el espejo de AWS porque Docker Hub corta a GitHub (paths-filter, 2026-12-16)
// deploy: fase 228 a master y staging, el push e3bb7ea74 murio en CI por un test del reporte de inactivos (regla de los nuevos), paths-filter, 2026-12-16
// deploy: version 1.11.0, por si el push 16fe55868 no llego a desplegar (no se sabe como salio su CI), paths-filter, 2026-12-16
import { ref, computed, onMounted, watch } from 'vue';
import { useQuasar, type QTableProps } from 'quasar';
import { createLogger } from 'src/utils/logger';
import {
  usePartnersApi,
  type PartnerListItem,
  type BenefitWithoutConversionRow,
} from 'src/composables/usePartnersApi';
import { useMembersApi } from 'src/composables/useMembersApi';
import { useAuthStore } from 'src/stores/useAuthStore';
import { formatPrice } from 'src/utils/format-price';
import { whatsappUrl } from 'src/utils/whatsapp';
import type { BranchOption } from 'src/types/member';
import PartnerFormDialog from 'src/components/partners/PartnerFormDialog.vue';
import PartnerQrDialog from 'src/components/partners/PartnerQrDialog.vue';
import PartnerConversionsTable from 'src/components/partners/PartnerConversionsTable.vue';
import PartnerSettleDialog from 'src/components/partners/PartnerSettleDialog.vue';
import SponsorsTab from 'src/components/sponsors/SponsorsTab.vue';
import { useSponsorsApi } from 'src/composables/useSponsorsApi';
import type { SponsorPrefill } from 'src/components/sponsors/SponsorEditorDialog.vue';

const log = createLogger('PartnersPage');
const $q = useQuasar();
const partnersApi = usePartnersApi();
const membersApi = useMembersApi();
const authStore = useAuthStore();

// =========================================================================
// Country selector (owner-only, calcado de ReportesPage). El endpoint de
// listado no filtra por país server-side (D-13: un tenant puede tener sedes
// AR+ES): el filtro se aplica cliente sobre `row.country`, mismo criterio
// que la columna Pais ya resuelve en cada fila.
// =========================================================================

const isOwner = computed(() => authStore.user?.role === 'owner');

const countryOptions = [
  { label: 'Argentina', value: 'AR' as const },
  { label: 'España', value: 'ES' as const },
];

const selectedCountry = ref<'AR' | 'ES'>('AR');

function onCountryChange() {
  // Filtro puramente cliente sobre `filteredPartners` (computed): no
  // dispara fetch. El branch filter queda como está — independiente del
  // país, mismo criterio que ReportesPage (no re-scopea la sede al cambiar
  // país).
}

// =========================================================================
// Tab state
// =========================================================================

const activeTab = ref('partners');

// D-26 / REVIEW-admin WR-03: la gestión de patrocinadores es SOLO de los admins de El Templo
// (la plataforma carga las marcas; los otros gimnasios solo las consumen). El gate real es el
// API (`isTemploPlatformAdmin`: rol de admin Y tenant El Templo). El front no conoce el tenant
// del usuario, así que además del rol owner/admin se usa el resultado de la primera llamada
// (`canManage`: 200/403): mientras no responde, o si responde 403, no se muestra la pestaña
// ni el botón `add_card` ni se puede abrir el editor.
const sponsorsApi = useSponsorsApi();
const hasSponsorRole = computed(() => ['owner', 'admin'].includes(authStore.user?.role ?? ''));
const sponsorsAllowed = ref(false);
const canManageSponsors = computed(() => hasSponsorRole.value && sponsorsAllowed.value);

watch(
  hasSponsorRole,
  (hasRole) => {
    if (!hasRole) {
      sponsorsAllowed.value = false;
      return;
    }
    void sponsorsApi.canManage().then((allowed) => {
      sponsorsAllowed.value = allowed;
    });
  },
  { immediate: true }
);

// Atajo de la fila (add_card): precarga el editor de patrocinadores desde un partner.
const sponsorPrefill = ref<SponsorPrefill | null>(null);

function createSponsorFromPartner(partner: PartnerListItem) {
  sponsorPrefill.value = {
    name: partner.name,
    country: partner.country === 'ES' ? 'ES' : 'AR',
    partnerId: partner.id,
    partnerName: partner.name,
    contactName: partner.contactName,
    contactPhone: partner.contactPhone,
  };
  activeTab.value = 'patrocinadores';
}

// =========================================================================
// Partners state
// =========================================================================

const partners = ref<PartnerListItem[]>([]);
const showFormDialog = ref(false);
const editingPartner = ref<PartnerListItem | null>(null);
const showQrDialog = ref(false);
const qrPartner = ref<PartnerListItem | null>(null);

// =========================================================================
// Beneficios sin conversión (D-08 reescrita) — reporte de seguimiento
// manual de la sede, propio del tab Conversiones.
// =========================================================================

const benefitsWithoutConversion = ref<BenefitWithoutConversionRow[]>([]);
const loadingBenefitsWithoutConversion = ref(false);

const benefitsWithoutConversionColumns: QTableProps['columns'] = [
  { name: 'referredName', label: 'Socio', field: 'referredName', align: 'left', sortable: true },
  { name: 'phone', label: 'Teléfono', field: 'referredPhone', align: 'left' },
  { name: 'partnerName', label: 'Partner', field: 'partnerName', align: 'left', sortable: true },
  { name: 'motivo', label: 'Motivo', field: 'motivo', align: 'left' },
  { name: 'fecha', label: 'Fecha', field: 'fechaRelevante', align: 'left', sortable: true },
];

function motivoLabel(motivo: BenefitWithoutConversionRow['motivo']): string {
  return motivo === 'semana_sin_conversion'
    ? 'Usó la semana y no compró'
    : 'Beneficio vencido sin usar';
}

function formatDateEs(iso: string): string {
  return new Date(iso).toLocaleDateString('es-AR');
}

// =========================================================================
// Liquidación (D-16) — reusa `partners`/`loadPartners` de la tabla CRUD:
// no hay un endpoint aparte, `comisionesPendientes`/`montoPendiente` ya
// vienen en PartnerListItem (agregados server-side). Tras liquidar se
// recarga desde el server (no se muta el estado local).
// =========================================================================

const showSettleDialog = ref(false);
const settlingPartner = ref<PartnerListItem | null>(null);

const partnersWithPendingCommissions = computed(() =>
  filteredPartners.value.filter((p) => p.comisionesPendientes > 0)
);

const liquidacionColumns: QTableProps['columns'] = [
  { name: 'name', label: 'Partner', field: 'name', align: 'left', sortable: true },
  {
    name: 'comisionesPendientes',
    label: 'Comisiones pendientes',
    field: 'comisionesPendientes',
    align: 'center',
    sortable: true,
  },
  { name: 'total', label: 'Total', field: 'montoPendiente', align: 'right', sortable: true },
  { name: 'acciones', label: 'Acciones', field: 'id', align: 'center' },
];

function openSettleDialog(partner: PartnerListItem) {
  settlingPartner.value = partner;
  showSettleDialog.value = true;
}

function onSettled() {
  // Fuente de verdad = server: recargar en vez de mutar `comisionesPendientes`
  // localmente (evita desincronía si otro admin liquidó en paralelo).
  loadPartners();
}

async function loadBenefitsWithoutConversion() {
  loadingBenefitsWithoutConversion.value = true;
  try {
    benefitsWithoutConversion.value = await partnersApi.listBenefitsWithoutConversion({
      branchId: selectedBranchId.value,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading benefits without conversion', { error: message });
    $q.notify({ type: 'negative', message: 'Error cargando los beneficios sin conversión' });
  } finally {
    loadingBenefitsWithoutConversion.value = false;
  }
}

const filteredPartners = computed(() =>
  isOwner.value ? partners.value.filter((p) => p.country === selectedCountry.value) : partners.value
);

// =========================================================================
// Branch filter (calcado de ReportesPage)
// =========================================================================

const selectedBranchId = ref<number | undefined>(undefined);
const branchOptions = ref<Array<{ label: string; value: number | undefined }>>([
  { label: 'Todas las sedes', value: undefined },
]);
const loadingBranches = ref(false);

const selectedBranchLabel = computed(() => {
  const match = branchOptions.value.find((o) => o.value === selectedBranchId.value);
  return match?.label ?? 'Todas las sedes';
});

async function fetchBranches() {
  loadingBranches.value = true;
  try {
    const branches = await membersApi.getBranches();
    branchOptions.value = [
      { label: 'Todas las sedes', value: undefined },
      ...branches.map((b: BranchOption) => ({ label: b.name, value: b.id })),
    ];
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error fetching branches', { error: message });
  } finally {
    loadingBranches.value = false;
  }
}

function onBranchChange() {
  loadPartners();
  loadBenefitsWithoutConversion();
}

// =========================================================================
// Table columns
// =========================================================================

const partnerColumns: QTableProps['columns'] = [
  { name: 'name', label: 'Nombre', field: 'name', align: 'left', sortable: true },
  { name: 'code', label: 'Codigo', field: 'code', align: 'left', sortable: true },
  { name: 'branchName', label: 'Sede', field: 'branchName', align: 'left', sortable: true },
  { name: 'beneficio', label: 'Beneficio', field: 'benefitType', align: 'left' },
  { name: 'comision', label: 'Comision', field: 'commissionValue', align: 'right' },
  { name: 'vinculos', label: 'Vinculos', field: 'vinculosTotal', align: 'center' },
  {
    name: 'comisionesPendientes',
    label: 'Comisiones pendientes',
    field: 'comisionesPendientes',
    align: 'center',
  },
  { name: 'estado', label: 'Estado', field: 'isActive', align: 'center' },
  { name: 'acciones', label: 'Acciones', field: 'id', align: 'center' },
];

// =========================================================================
// Display helpers
// =========================================================================

function benefitLabel(row: PartnerListItem): string {
  if (row.benefitType === 'free_pass') return 'Semana gratis';
  return `${row.benefitValue}% primera cuota`;
}

function commissionLabel(row: PartnerListItem): string {
  if (row.commissionType === 'none') return 'Sin comision';
  return formatPrice(row.commissionValue, row.currency);
}

// =========================================================================
// Data loading
// =========================================================================

async function loadPartners() {
  try {
    partners.value = await partnersApi.listPartners({ branchId: selectedBranchId.value });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading partners', { error: message });
    $q.notify({ type: 'negative', message: 'Error cargando los partners' });
  }
}

// =========================================================================
// Dialog actions
// =========================================================================

function openCreateDialog() {
  editingPartner.value = null;
  showFormDialog.value = true;
}

function openEditDialog(partner: PartnerListItem) {
  editingPartner.value = partner;
  showFormDialog.value = true;
}

function openQrDialog(partner: PartnerListItem) {
  qrPartner.value = partner;
  showQrDialog.value = true;
}

function onPartnerSaved() {
  $q.notify({ type: 'positive', message: 'Partner guardado correctamente' });
  loadPartners();
}

// =========================================================================
// Lifecycle
// =========================================================================

onMounted(() => {
  fetchBranches();
  loadPartners();
  loadBenefitsWithoutConversion();
});
</script>
