<template>
  <q-page class="q-pa-md">
    <!-- ================================================================== -->
    <!-- Header -->
    <!-- ================================================================== -->
    <div class="row items-center q-mb-md">
      <div class="col">
        <div class="text-h5">Reportes</div>
        <div class="text-caption text-grey-7">
          Listas operativas — para actuar (contactar, cobrar, exportar)
        </div>
      </div>
    </div>

    <!-- ================================================================== -->
    <!-- Global Filters: Country (owner only) + Branch -->
    <!-- ================================================================== -->
    <div class="row items-center q-gutter-sm q-mb-md">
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
    <!-- Tabs -->
    <!-- ================================================================== -->
    <q-tabs
      v-model="activeTab"
      dense
      align="left"
      class="q-mb-md"
      active-color="primary"
      indicator-color="primary"
    >
      <q-tab name="accesos" label="Accesos" icon="login" />
      <q-tab name="asistencia" label="Asistencia" icon="how_to_reg" />
      <q-tab name="cobros" label="Cobros" icon="payments" />
      <q-tab name="vencimientos" label="Vencimientos" icon="event_busy" />
      <q-tab name="renovaciones" label="Renovaciones" icon="autorenew" />
      <!-- Pelotita: ausentes (presencial activo, 7+ días sin venir) a los que todavía no se
           les mandó ningún mensaje en esta ausencia. También suma a Reportes en el menú. -->
      <q-tab name="inactivos" label="Sin asistencia" icon="person_off">
        <q-badge
          v-if="adminStore.inactivePendingCount > 0"
          color="negative"
          floating
          rounded
          :label="adminStore.inactivePendingCount"
        />
      </q-tab>
      <!-- Bajas del mes (2026-12-17): la misma lista que Analíticas → Miembros, acá para que
           gestión (que no entra a Analíticas) la vea. -->
      <q-tab name="bajas" label="Bajas del mes" icon="person_remove" />
      <q-tab name="deudas" label="Deudas" icon="request_quote" />
      <q-tab name="conversion" label="Conversión" icon="trending_up" />
      <!-- Badge de SP de app pendientes de contactar (misma pelotita que Reportes
           en el nav): flotante arriba a la derecha de la tab, como notificación. -->
      <q-tab name="sesiones-de-prueba" label="Sesiones de Prueba" icon="how_to_reg">
        <q-badge
          v-if="adminStore.appTrialsPendingCount > 0"
          color="negative"
          floating
          rounded
          :label="adminStore.appTrialsPendingCount"
        />
      </q-tab>
      <!-- Fase 194 (D-19/D-18): lista de seguimiento de invitados y reporte del programa.
           Gestion/admin_sede/admin/owner (el API responde 403 al resto). El numerito rojo son
           los invitados "para contactar" que todavía no recibieron ningún mensaje. -->
      <q-tab
        v-if="invitationsTabVisible"
        name="invitaciones"
        label="Invitaciones"
        icon="card_giftcard"
      >
        <q-badge
          v-if="adminStore.invitationsBadgeCount > 0"
          color="negative"
          floating
          rounded
          :label="adminStore.invitationsBadgeCount"
        />
      </q-tab>
      <!-- Fase 204 (D-16): reporte Wellhub. Autocarga: no pasa por fetchTabData. -->
      <q-tab name="wellhub" label="Wellhub" icon="fitness_center" />
      <!-- Recategorización: agregado CROSS-SEDE (dry-run del cron sobre todo
           el gimnasio). El API se lo deniega a los roles de alcance forzado
           (admin_sede), así que la pestaña se oculta en vez de mostrarles un
           error. -->
      <q-tab
        v-if="!branchScoped"
        name="recategorizacion"
        label="Recategorización"
        icon="sync_alt"
      />
      <!-- Origen de altas (fase 195): embudo por canal/campaña/sede con
           facturación y gasto publicitario → solo owner/admin (el API lo
           exige igual: 403 al resto). -->
      <q-tab v-if="isAdminOrOwner" name="origen-altas" label="Origen de altas" icon="campaign" />
    </q-tabs>

    <q-tab-panels v-model="activeTab" animated>
      <!-- ================================================================ -->
      <!-- Accesos Tab -->
      <!-- ================================================================ -->
      <q-tab-panel name="accesos">
        <div class="row items-center q-gutter-sm q-mb-md">
          <div class="col-auto">
            <q-btn-dropdown outline :label="accessDateLabel" icon="date_range" dense>
              <q-list dense>
                <q-item
                  v-for="preset in datePresets"
                  :key="preset.label"
                  clickable
                  v-close-popup
                  @click="applyAccessPreset(preset)"
                >
                  <q-item-section>{{ preset.label }}</q-item-section>
                </q-item>
                <q-separator />
                <q-item clickable @click="showAccessCustomRange = !showAccessCustomRange">
                  <q-item-section>Personalizado</q-item-section>
                  <q-item-section side>
                    <q-icon :name="showAccessCustomRange ? 'expand_less' : 'expand_more'" />
                  </q-item-section>
                </q-item>
                <template v-if="showAccessCustomRange">
                  <q-item>
                    <q-item-section>
                      <q-input
                        v-model="accessCustomFrom"
                        type="date"
                        label="Desde"
                        dense
                        outlined
                      />
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>
                      <q-input v-model="accessCustomTo" type="date" label="Hasta" dense outlined />
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>
                      <q-btn
                        label="Aplicar"
                        color="primary"
                        dense
                        flat
                        v-close-popup
                        @click="applyAccessCustomRange"
                      />
                    </q-item-section>
                  </q-item>
                </template>
              </q-list>
            </q-btn-dropdown>
          </div>

          <div class="col-auto" style="min-width: 200px">
            <q-input
              v-model="accessSearch"
              label="Buscar miembro"
              dense
              outlined
              clearable
              debounce="400"
              @update:model-value="fetchAccessData"
            >
              <template #prepend>
                <q-icon name="search" />
              </template>
            </q-input>
          </div>

          <div class="col-auto" style="min-width: 140px">
            <q-select
              v-model="accessSource"
              :options="sourceOptions"
              label="Fuente"
              dense
              outlined
              emit-value
              map-options
              @update:model-value="fetchAccessData"
            />
          </div>

          <q-space />

          <div class="col-auto">
            <q-btn
              outline
              icon="download"
              label="Exportar Excel"
              color="primary"
              :loading="exportingAccess"
              @click="onExportAccess"
            />
          </div>
        </div>

        <q-table
          :rows="accessRows"
          :columns="accessColumns"
          row-key="id"
          :loading="loadingAccess"
          :pagination="accessPagination"
          :rows-per-page-options="[20, 50, 100]"
          @request="onAccessRequest"
          flat
          bordered
        >
          <!-- Fase 204 (D-14): Wellhub (validada o a mano) se distingue con su color. -->
          <template #body-cell-source="props">
            <q-td :props="props">
              <q-chip
                v-if="isWellhubSource(props.row.source)"
                dense
                :color="WELLHUB_COLOR"
                text-color="white"
                :label="sourceLabels[props.row.source as AttendanceSource]"
              />
              <span v-else>{{
                sourceLabels[props.row.source as AttendanceSource] ?? props.row.source
              }}</span>
            </q-td>
          </template>
          <template #no-data>
            <div class="full-width text-center q-pa-lg text-grey-6">
              No hay registros de acceso para los filtros seleccionados
            </div>
          </template>
        </q-table>
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Asistencia Tab (Phase 117 — operativo para gestion) -->
      <!-- ================================================================ -->
      <q-tab-panel name="asistencia">
        <AsistenciaTab
          :data="attendanceData"
          :loading="loadingAttendance"
          :unique-members="uniqueMembersData"
          :check-in-adoption="checkInAdoptionData"
          :branch-id="selectedBranchId"
        />
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Cobros Tab -->
      <!-- ================================================================ -->
      <q-tab-panel name="cobros">
        <div class="row items-center q-gutter-sm q-mb-md">
          <div class="col-auto">
            <q-btn-dropdown outline :label="chargesDateLabel" icon="date_range" dense>
              <q-list dense>
                <q-item
                  v-for="preset in datePresets"
                  :key="preset.label"
                  clickable
                  v-close-popup
                  @click="applyChargesPreset(preset)"
                >
                  <q-item-section>{{ preset.label }}</q-item-section>
                </q-item>
                <q-separator />
                <q-item clickable @click="showChargesCustomRange = !showChargesCustomRange">
                  <q-item-section>Personalizado</q-item-section>
                  <q-item-section side>
                    <q-icon :name="showChargesCustomRange ? 'expand_less' : 'expand_more'" />
                  </q-item-section>
                </q-item>
                <template v-if="showChargesCustomRange">
                  <q-item>
                    <q-item-section>
                      <q-input
                        v-model="chargesCustomFrom"
                        type="date"
                        label="Desde"
                        dense
                        outlined
                      />
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>
                      <q-input v-model="chargesCustomTo" type="date" label="Hasta" dense outlined />
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>
                      <q-btn
                        label="Aplicar"
                        color="primary"
                        dense
                        flat
                        v-close-popup
                        @click="applyChargesCustomRange"
                      />
                    </q-item-section>
                  </q-item>
                </template>
              </q-list>
            </q-btn-dropdown>
          </div>

          <div class="col-auto" style="min-width: 200px">
            <q-input
              v-model="chargesSearch"
              label="Buscar miembro"
              dense
              outlined
              clearable
              debounce="400"
              @update:model-value="fetchChargesData"
            >
              <template #prepend>
                <q-icon name="search" />
              </template>
            </q-input>
          </div>

          <div class="col-auto" style="min-width: 160px">
            <q-select
              v-model="chargesPaymentMethod"
              :options="paymentMethodFilterOptions"
              label="Metodo"
              dense
              outlined
              emit-value
              map-options
              @update:model-value="fetchChargesData"
            />
          </div>

          <q-space />

          <div class="col-auto">
            <q-btn
              outline
              icon="download"
              label="Exportar Excel"
              color="primary"
              :loading="exportingCharges"
              @click="onExportCharges"
            />
          </div>
        </div>

        <q-table
          :rows="chargesRows"
          :columns="chargesColumns"
          row-key="id"
          :loading="loadingCharges"
          :pagination="chargesPagination"
          :rows-per-page-options="[20, 50, 100]"
          @request="onChargesRequest"
          flat
          bordered
        >
          <template #body="props">
            <q-tr :props="props" :class="props.row.voidedAt ? 'text-grey-5 text-strike' : ''">
              <q-td v-for="col in props.cols" :key="col.name" :props="props">
                <template v-if="col.name === 'estado'">
                  <q-badge v-if="props.row.voidedAt" color="negative" label="ANULADO" />
                  <q-badge v-else color="positive" label="Vigente" />
                </template>
                <template v-else>
                  {{ col.value }}
                </template>
              </q-td>
            </q-tr>
          </template>
          <template #no-data>
            <div class="full-width text-center q-pa-lg text-grey-6">
              No hay cobros para los filtros seleccionados
            </div>
          </template>
        </q-table>
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Vencimientos Tab -->
      <!-- ================================================================ -->
      <q-tab-panel name="vencimientos">
        <div class="row items-center q-gutter-sm q-mb-md">
          <div class="col-auto">
            <q-input
              v-model="expiringFrom"
              type="date"
              label="Vence desde"
              dense
              outlined
              style="width: 180px"
              @update:model-value="fetchExpiringData"
            />
          </div>

          <div class="col-auto">
            <q-input
              v-model="expiringTo"
              type="date"
              label="Vence hasta"
              dense
              outlined
              style="width: 180px"
              @update:model-value="fetchExpiringData"
            />
          </div>

          <div class="col-auto">
            <q-toggle
              v-model="expiringIncludeRenewed"
              label="Incluir ya renovados"
              @update:model-value="fetchExpiringData"
            >
              <q-tooltip>
                Por defecto se ocultan los alumnos que ya tienen una membresia futura cargada (ya
                renovaron). Activalo para verlos igual.
              </q-tooltip>
            </q-toggle>
          </div>

          <q-space />

          <div class="col-auto">
            <q-btn
              outline
              icon="download"
              label="Exportar Excel"
              color="primary"
              :loading="exportingExpiring"
              @click="onExportExpiring"
            />
          </div>
        </div>

        <q-table
          :rows="expiringRows"
          :columns="expiringColumns"
          row-key="userId"
          :loading="loadingExpiring"
          flat
          bordered
          :pagination="{ rowsPerPage: 0 }"
          hide-pagination
        >
          <template #body-cell-memberName="props">
            <q-td :props="props">
              {{ props.row.memberName }}
              <q-badge
                v-if="props.row.hasFutureCoverage"
                color="positive"
                class="q-ml-sm"
                label="Ya renovó"
              >
                <q-tooltip>
                  Ya tiene una membresia futura cargada de la misma categoria.
                </q-tooltip>
              </q-badge>
            </q-td>
          </template>
          <template #body-cell-daysRemaining="props">
            <q-td :props="props">
              <template v-if="props.row.daysRemaining > 0">
                {{ props.row.daysRemaining }}
              </template>
              <template v-else-if="props.row.daysRemaining === 0">
                <span class="text-warning text-weight-bold">Hoy</span>
              </template>
              <template v-else>
                <span class="text-negative text-weight-bold">
                  Vencido {{ Math.abs(props.row.daysRemaining) }}d
                </span>
              </template>
            </q-td>
          </template>
          <template #body-cell-acciones="props">
            <q-td :props="props">
              <q-btn
                round
                flat
                dense
                icon="chat"
                color="positive"
                :disable="!props.row.phone"
                @click="contactMember(props.row.phone)"
              >
                <q-tooltip>Contactar por WhatsApp</q-tooltip>
              </q-btn>
            </q-td>
          </template>
          <template #no-data>
            <div class="full-width text-center q-pa-lg text-grey-6">
              No hay miembros con vencimientos proximos
            </div>
          </template>
        </q-table>
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Renovaciones Tab (SPEC 2026-09-24 — ex página propia /renovaciones,
           mudada acá el mismo día: capa operativa de vencimientos, mismos
           roles que Reportes). Sede/tab/semana viven en la query -->
      <!-- ================================================================ -->
      <q-tab-panel name="renovaciones">
        <RenovacionesTab :branch-id="selectedBranchId" />
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Inactivos Tab -->
      <!-- ================================================================ -->
      <q-tab-panel name="inactivos">
        <!-- 2026-12-17: buscador sobre las filas ya cargadas (las dos listas). Misma regla que
             Renovaciones: nombre sin acentos o teléfono. No cambia el Excel ni los pendientes. -->
        <div class="row q-mb-md">
          <q-input
            v-model="inactiveSearch"
            outlined
            dense
            clearable
            debounce="200"
            label="Buscar alumno"
            style="min-width: 220px"
            data-testid="sin-asistencia-buscar"
          >
            <template #prepend>
              <q-icon name="search" />
            </template>
          </q-input>
        </div>

        <!-- Franco, 2026-12-16: los nuevos en su primer mes van en una lista aparte, arriba. -->
        <div class="q-mb-lg" data-testid="sin-asistencia-nuevos">
          <div class="text-subtitle1 text-weight-medium">Nuevos en su primer mes</div>
          <div class="text-caption text-grey-7 q-mb-sm">
            Primer mes de su primera membresía y faltan hace {{ INACTIVE_NEW_MEMBER_DAYS }} días o
            más ({{ INACTIVE_NEW_MEMBER_DAYS * 2 }} si vienen 1 vez por semana). No cambia con los
            días de la lista de abajo.
          </div>
          <SinAsistenciaTable
            :rows="inactiveNewRows"
            :columns="inactiveNewColumns"
            :loading="loadingInactive"
            :saving-user-id="savingInactiveUserId"
            :empty-text="
              inactiveHasSearch
                ? 'Ningún alumno nuevo coincide con la búsqueda'
                : 'Ningún alumno nuevo está faltando'
            "
            :save-note="onInactiveNoteSave"
            @set-messages="onInactiveMessageSet"
          />
        </div>

        <div class="text-subtitle1 text-weight-medium q-mb-sm">Resto de los socios</div>
        <div class="row items-center q-gutter-sm q-mb-md">
          <div class="col-auto">
            <q-input
              v-model.number="inactiveMinDays"
              type="number"
              label="Desde (días sin venir)"
              dense
              outlined
              :min="1"
              :max="999"
              style="width: 180px"
              @update:model-value="fetchInactiveData"
            />
          </div>
          <div class="col-auto">
            <q-input
              v-model.number="inactiveMaxDays"
              type="number"
              label="Hasta (días sin venir)"
              dense
              outlined
              :min="1"
              :max="999"
              style="width: 180px"
              :error="inactiveWindow === null"
              error-message="Tiene que ser igual o mayor que el desde"
              hide-bottom-space
              @update:model-value="fetchInactiveData"
            />
          </div>
          <div class="col-auto text-caption text-grey-7" style="max-width: 420px">
            Solo membresías presenciales activas. A quien viene 1 vez por semana se le dan el doble
            de días. El número rojo de pendientes cuenta a los nuevos de arriba y a quienes faltan
            entre {{ INACTIVE_DEFAULT_MIN_DAYS }} y {{ INACTIVE_DEFAULT_MAX_DAYS }} días, si todavía
            no recibieron mensaje. El Excel trae las dos listas.
          </div>

          <q-space />

          <div class="col-auto">
            <q-btn
              outline
              icon="download"
              label="Exportar Excel"
              color="primary"
              :loading="exportingInactive"
              :disable="inactiveWindow === null"
              @click="onExportInactive"
            />
          </div>
        </div>

        <SinAsistenciaTable
          :rows="inactiveRestRows"
          :columns="inactiveColumns"
          :loading="loadingInactive"
          :saving-user-id="savingInactiveUserId"
          :empty-text="
            inactiveHasSearch
              ? 'Ningún socio coincide con la búsqueda'
              : 'No hay socios ausentes con los filtros seleccionados'
          "
          :save-note="onInactiveNoteSave"
          @set-messages="onInactiveMessageSet"
        />
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Bajas del mes Tab: misma tarjeta que Analíticas → Miembros. -->
      <!-- ================================================================ -->
      <q-tab-panel name="bajas">
        <BajasDelMesCard :branch-id="selectedBranchId" :country="countryScope" />
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Deudas Tab (revisión v5.4): morosidad para gestion/admin/owner. -->
      <!-- El coach no llega a Reportes → ve /deudas por fuera. Reusa el -->
      <!-- mismo componente que el tab "Por deuda" del hub Deudas. -->
      <!-- ================================================================ -->
      <q-tab-panel name="deudas">
        <PorDeudaTab
          :branch-options="branchOptions"
          :display-currency="displayCurrency"
          :country-scope="countryScope"
          :is-owner="isOwner"
        />
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Conversión de Trials Tab (Phase 102-07) -->
      <!-- ================================================================ -->
      <q-tab-panel name="conversion">
        <div class="row items-center q-gutter-sm q-mb-md">
          <div class="col-auto">
            <q-btn-dropdown outline :label="conversionDateLabel" icon="date_range" dense>
              <q-list dense>
                <q-item
                  v-for="preset in conversionDatePresets"
                  :key="preset.label"
                  clickable
                  v-close-popup
                  @click="applyConversionPreset(preset)"
                >
                  <q-item-section>{{ preset.label }}</q-item-section>
                </q-item>
              </q-list>
            </q-btn-dropdown>
          </div>
          <div class="col-auto text-caption text-grey-7">
            {{ conversionDateFrom }} al {{ conversionDateTo }}
          </div>
        </div>

        <div v-if="loadingConversion" class="flex flex-center q-pa-lg">
          <q-spinner-dots size="40px" color="primary" />
        </div>

        <div v-else-if="conversionReport">
          <!-- KPI Cards -->
          <div class="row q-col-gutter-sm q-mb-md">
            <div class="col-6 col-md-3">
              <q-card flat bordered>
                <q-card-section class="q-pa-sm">
                  <div class="text-caption text-grey-7">Conversión</div>
                  <div class="text-h5 text-weight-bold">
                    {{ formatPct(conversionReport.totals.conversionRatePct) }}
                  </div>
                  <div class="text-caption text-grey-7">
                    {{ conversionReport.totals.convertedCount }} de
                    {{ conversionReport.totals.trialsCount }} leads
                  </div>
                </q-card-section>
              </q-card>
            </div>
            <div class="col-6 col-md-3">
              <q-card flat bordered>
                <q-card-section class="q-pa-sm">
                  <div class="text-caption text-grey-7">Mediana días a conversión</div>
                  <div class="text-h5 text-weight-bold">
                    {{
                      conversionReport.totals.medianDaysToConvert !== null
                        ? `${conversionReport.totals.medianDaysToConvert}d`
                        : '—'
                    }}
                  </div>
                </q-card-section>
              </q-card>
            </div>
            <div class="col-6 col-md-3">
              <q-card flat bordered>
                <q-card-section class="q-pa-sm">
                  <div class="text-caption text-grey-7">Revenue de convertidos</div>
                  <div class="text-h5 text-weight-bold">
                    {{ formatPrice(conversionReport.totals.revenueFromConverted, displayCurrency) }}
                  </div>
                </q-card-section>
              </q-card>
            </div>
            <div class="col-6 col-md-3">
              <q-card flat bordered>
                <q-card-section class="q-pa-sm">
                  <div class="text-caption text-grey-7">Revenue por trial</div>
                  <div class="text-h5 text-weight-bold">
                    {{ formatPrice(conversionReport.totals.revenuePerTrial, displayCurrency) }}
                  </div>
                </q-card-section>
              </q-card>
            </div>
          </div>

          <!-- Breakdowns -->
          <div class="row q-col-gutter-md q-mb-md">
            <div class="col-12 col-md-6">
              <q-card flat bordered>
                <q-card-section class="q-pb-none">
                  <div class="text-subtitle2 text-weight-bold">Por sede</div>
                </q-card-section>
                <q-table
                  :rows="conversionReport.byBranch"
                  :columns="branchBreakdownColumns"
                  row-key="branchId"
                  flat
                  :pagination="{ rowsPerPage: 0 }"
                  hide-pagination
                />
              </q-card>
            </div>
            <div class="col-12 col-md-6">
              <q-card flat bordered>
                <q-card-section class="q-pb-none">
                  <div class="text-subtitle2 text-weight-bold">Por turno</div>
                </q-card-section>
                <q-table
                  :rows="conversionReport.byShift"
                  :columns="shiftBreakdownColumns"
                  row-key="shift"
                  flat
                  :pagination="{ rowsPerPage: 0 }"
                  hide-pagination
                />
              </q-card>
            </div>
            <div class="col-12">
              <q-card flat bordered>
                <q-card-section class="q-pb-none">
                  <div class="text-subtitle2 text-weight-bold">Por horario</div>
                </q-card-section>
                <q-table
                  :rows="conversionReport.byHourSlot"
                  :columns="hourBreakdownColumns"
                  row-key="hour"
                  flat
                  :pagination="{ rowsPerPage: 0 }"
                  hide-pagination
                />
              </q-card>
            </div>
          </div>

          <!-- Pending leads -->
          <q-card flat bordered>
            <q-card-section class="q-pb-none">
              <div class="text-subtitle2 text-weight-bold">
                Leads pendientes ({{ conversionReport.pendingLeads.length }})
              </div>
              <div class="text-caption text-grey-7">
                No convirtieron todavía — ordenados por más antiguos primero
              </div>
            </q-card-section>
            <q-table
              :rows="conversionReport.pendingLeads"
              :columns="pendingLeadsColumns"
              row-key="userId"
              flat
              :pagination="{ rowsPerPage: 20 }"
            >
              <template #body-cell-acciones="props">
                <q-td :props="props">
                  <q-btn
                    round
                    flat
                    dense
                    icon="chat"
                    color="positive"
                    :disable="!props.row.phone"
                    @click="contactMember(props.row.phone)"
                  >
                    <q-tooltip>Contactar por WhatsApp</q-tooltip>
                  </q-btn>
                  <q-btn
                    round
                    flat
                    dense
                    icon="person"
                    color="primary"
                    :to="`/alumnos/${props.row.userId}`"
                  >
                    <q-tooltip>Ver alumno</q-tooltip>
                  </q-btn>
                </q-td>
              </template>
              <template #no-data>
                <div class="full-width text-center q-pa-lg text-grey-6">
                  Sin leads pendientes en este período
                </div>
              </template>
            </q-table>
          </q-card>
        </div>
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Sesiones de Prueba Tab (Phase 114) -->
      <!-- ================================================================ -->
      <q-tab-panel name="sesiones-de-prueba">
        <TrialSessionsReport :branch-id="selectedBranchId" :country="countryScope" />
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Invitaciones Tab (Fase 194: D-18 lista de seguimiento + D-19 reporte del programa) -->
      <!-- ================================================================ -->
      <q-tab-panel v-if="invitationsTabVisible" name="invitaciones">
        <InvitationsReport
          :branch-options="branchOptions"
          :show-program-report="invitationProgramReportVisible"
        />
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Wellhub Tab (Fase 204: D-16 reporte único + D-22 tasa a socio) -->
      <!-- ================================================================ -->
      <q-tab-panel name="wellhub">
        <WellhubReport :branch-options="branchOptions" :branch-id="selectedBranchId" />
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Recategorización multisucursal (banner) -->
      <!-- ================================================================ -->
      <q-tab-panel name="recategorizacion">
        <RecategorizacionReport />
      </q-tab-panel>

      <!-- ================================================================ -->
      <!-- Origen de altas (fase 195: atribución, gasto de Meta, Search Console) -->
      <!-- ================================================================ -->
      <q-tab-panel v-if="isAdminOrOwner" name="origen-altas">
        <OrigenAltasReport :branch-id="selectedBranchId" :country="countryScope" />
      </q-tab-panel>
    </q-tab-panels>
  </q-page>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import { isAxiosError } from 'axios';
import { useQuasar, type QTableColumn, type QTableProps } from 'quasar';
import { useReportsApi } from 'src/composables/useReportsApi';
import { useAnalyticsApi } from 'src/composables/useAnalyticsApi';
import { useMembersApi } from 'src/composables/useMembersApi';
import { useAuthStore } from 'src/stores/useAuthStore';
import { isBranchScopedRole } from 'src/utils/branch-scope';
import { useAdminStore } from 'src/stores/useAdminStore';
import { createLogger } from 'src/utils/logger';
import { extractError } from 'src/utils/extract-error';
import { WELLHUB_COLOR, isWellhubSource } from 'src/utils/wellhub-label';
import { sourceLabels, type AttendanceSource } from 'src/types/attendance';
import { formatPrice } from 'src/utils/format-price';
import { painPointLabel } from 'src/utils/primer-mes-labels';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_FILTER_OPTIONS,
  type PaymentMethod,
  type LegacyPaymentMethod,
} from 'src/types/transaction';
import type {
  AccessReportRow,
  ChargeReportRow,
  ExpiringReportRow,
  InactiveReportRow,
  TrialConversionReport,
} from 'src/types/report';
import type { BranchOption } from 'src/types/member';
import type {
  AttendanceAnalytics,
  UniqueMembersMetric,
  CheckInAdoptionRow,
  AnalyticsFilters,
} from 'src/types/analytics';
import TrialSessionsReport from 'src/components/reports/TrialSessionsReport.vue';
import RecategorizacionReport from 'src/components/reports/RecategorizacionReport.vue';
import OrigenAltasReport from 'src/components/reports/OrigenAltasReport.vue';
import AsistenciaTab from 'src/components/analytics/AsistenciaTab.vue';
import PorDeudaTab from 'src/components/deudas/PorDeudaTab.vue';
import RenovacionesTab from 'src/components/renovaciones/RenovacionesTab.vue';
import InvitationsReport from 'src/components/reports/InvitationsReport.vue';
import SinAsistenciaTable from 'src/components/seguimiento/SinAsistenciaTable.vue';
import BajasDelMesCard from 'src/components/analytics/BajasDelMesCard.vue';
import { filterRenewalsBySearch } from 'src/utils/renewals-search';
import WellhubReport from 'src/components/reports/WellhubReport.vue';

// -- Setup -------------------------------------------------------------------

const log = createLogger('ReportesPage');
const $q = useQuasar();
const reportsApi = useReportsApi();
const analyticsApi = useAnalyticsApi();
const membersApi = useMembersApi();
const authStore = useAuthStore();
const adminStore = useAdminStore();

// -- Country selector (owner-only per D-06 / D-10) ---------------------------

const isOwner = computed(() => authStore.user?.role === 'owner');
// Origen de altas: facturación + gasto publicitario → owner/admin (como el API).
const isAdminOrOwner = computed(() => ['owner', 'admin'].includes(authStore.user?.role ?? ''));

const countryOptions = [
  { label: 'Argentina', value: 'AR' as const },
  { label: 'España', value: 'ES' as const },
];

// Default Argentina per D-06; no persistence (D-06 "Claude's Discretion")
const selectedCountry = ref<'AR' | 'ES'>('AR');

// Derived currency for formatters that don't have a row-level `currency` field.
const displayCurrency = computed<'ARS' | 'EUR'>(() =>
  selectedCountry.value === 'ES' ? 'EUR' : 'ARS'
);

// Scope helper for API calls: owner passes their selection, non-owner omits
// (server derives from branch via preHandler per Plan 03).
const countryScope = computed<'AR' | 'ES' | undefined>(() =>
  isOwner.value ? selectedCountry.value : undefined
);

async function onCountryChange() {
  await fetchTabData();
}

// -- Row-level price formatter ----------------------------------------------

function formatRowCurrency(value: number, row: { currency?: string } | undefined): string {
  // Row carries `currency` when server populates it (Plan 06 charges/expiring);
  // otherwise fall back to the page-level derived currency.
  return formatPrice(value, row?.currency ?? displayCurrency.value);
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function formatDateTime(dateStr: string): string {
  const d = new Date(dateStr);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// -- Branch filter -----------------------------------------------------------

const route = useRoute();

// Renovaciones (SPEC 2026-09-24): al volver de Cobros con `?branch=` (deep
// link del tab), el prop tiene que estar listo en el MISMO render que monta
// el tab — el tab activo se monta de una (q-tab-panels no espera). Por eso
// esto se lee de forma SÍNCRONA acá (no en el `fetchBranches` async de abajo):
// si esperáramos a que resuelva `getBranches()`, el tab ya habría hecho su
// propio `fetchRows()`/`syncQuery()` con `branchId=undefined` y pisado el
// `?branch=` de la URL antes de que este efecto corriera. Se valida (existe
// en `branchOptions`, admin_sede forzado a la suya) una vez que `fetchBranches`
// resuelve, más abajo.
function initialBranchIdFromQuery(): number | undefined {
  const raw = route.query.branch;
  const value = typeof raw === 'string' ? Number(raw) : NaN;
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

const selectedBranchId = ref<number | undefined>(initialBranchIdFromQuery());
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
    // Rol de alcance forzado (admin_sede): sin "Todas las sedes" — el API le
    // exige una sede y le preseleccionamos la primera de las suyas.
    const scoped = isBranchScopedRole(authStore.user?.role);
    branchOptions.value = scoped
      ? branches.map((b: BranchOption) => ({ label: b.name, value: b.id }))
      : [
          { label: 'Todas las sedes', value: undefined },
          ...branches.map((b: BranchOption) => ({ label: b.name, value: b.id })),
        ];
    if (scoped) {
      // admin_sede: su sede forzada, aunque la URL (o el `?branch=` de un
      // deep link de Renovaciones) traiga otra.
      if (!branches.some((b: BranchOption) => b.id === selectedBranchId.value)) {
        selectedBranchId.value = branches[0]?.id;
      }
    } else if (
      selectedBranchId.value !== undefined &&
      !branches.some((b: BranchOption) => b.id === selectedBranchId.value)
    ) {
      // `?branch=` inválido / de una sede que ya no existe: cae a "Todas las sedes".
      selectedBranchId.value = undefined;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error fetching branches', { error: message });
  } finally {
    loadingBranches.value = false;
  }
}

function onBranchChange() {
  fetchTabData();
}

// -- Date range helpers (shared) ---------------------------------------------

interface DatePreset {
  label: string;
  getRange: () => { dateFrom: string; dateTo: string };
}

function getMonthStart(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function getMonthEnd(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

const datePresets: DatePreset[] = [
  {
    label: 'Este mes',
    getRange: () => ({
      dateFrom: toIsoDate(getMonthStart(new Date())),
      dateTo: toIsoDate(getMonthEnd(new Date())),
    }),
  },
  {
    label: 'Mes anterior',
    getRange: () => {
      const d = new Date();
      d.setMonth(d.getMonth() - 1);
      return {
        dateFrom: toIsoDate(getMonthStart(d)),
        dateTo: toIsoDate(getMonthEnd(d)),
      };
    },
  },
  {
    label: 'Ultimos 3 meses',
    getRange: () => {
      const d = new Date();
      d.setMonth(d.getMonth() - 2);
      return {
        dateFrom: toIsoDate(getMonthStart(d)),
        dateTo: toIsoDate(getMonthEnd(new Date())),
      };
    },
  },
  {
    label: 'Este ano',
    getRange: () => ({
      dateFrom: toIsoDate(new Date(new Date().getFullYear(), 0, 1)),
      dateTo: toIsoDate(getMonthEnd(new Date())),
    }),
  },
];

// -- Tab state ---------------------------------------------------------------

const VALID_TABS = [
  'accesos',
  'asistencia',
  'cobros',
  'vencimientos',
  'renovaciones',
  'inactivos',
  'bajas',
  'deudas',
  'conversion',
  'sesiones-de-prueba',
  'invitaciones',
  'wellhub',
  'recategorizacion',
  'origen-altas',
];
const initialTab = (() => {
  const q = route.query.tab;
  return typeof q === 'string' && VALID_TABS.includes(q) ? q : 'accesos';
})();
const activeTab = ref(initialTab);

// Rol de alcance forzado por sede (admin_sede): sin pestaña de Recategorización
// y sin opción "Todas las sedes" en el selector.
const branchScoped = computed(() => isBranchScopedRole(authStore.user?.role));

// Fase 194 (D-19/D-18): la lista de seguimiento trae teléfonos de invitados y el API la limita a
// gestion/admin_sede/admin/owner (403 al resto): la pestaña se oculta en vez de mostrar un error.
const invitationsTabVisible = computed(() => {
  const role = authStore.user?.role;
  return role === 'gestion' || role === 'admin_sede' || role === 'admin' || role === 'owner';
});
// El reporte del programa (KPIs por mes) sigue siendo solo gestion/admin/owner: a un admin de
// sede el API le responde 403, así que dentro de la pestaña ni se pide.
const invitationProgramReportVisible = computed(() => {
  const role = authStore.user?.role;
  return role === 'gestion' || role === 'admin' || role === 'owner';
});

// Pestañas que el rol no ve (deep link con `?tab=`): se vuelve a la primera.
function isTabAllowed(tab: string): boolean {
  if (tab === 'recategorizacion') return !branchScoped.value;
  if (tab === 'origen-altas') return isAdminOrOwner.value;
  if (tab === 'invitaciones') return invitationsTabVisible.value;
  return true;
}
if (!isTabAllowed(activeTab.value)) {
  activeTab.value = 'accesos';
}

// Ya estando en Reportes la URL puede cambiar de pestaña (el aviso de Renovaciones lleva a
// `?tab=invitaciones&estado=para_contactar`): la pantalla no se vuelve a montar, así que se escucha.
watch(
  () => route.query.tab,
  (tab) => {
    if (typeof tab === 'string' && VALID_TABS.includes(tab) && isTabAllowed(tab)) {
      activeTab.value = tab;
    }
  }
);

// -- Source filter options ---------------------------------------------------

const sourceOptions = [
  { label: 'Todas', value: undefined as string | undefined },
  { label: 'QR', value: 'qr' },
  { label: 'Manual', value: 'manual' },
  { label: 'Wellhub', value: 'wellhub' },
];

// -- Payment method filter options -------------------------------------------

// Filtro del reporte de cobros: usa el set de FILTRO (incluye domiciliación),
// no el de cobro. Filtrar por un método sin movimientos devuelve vacío, así que
// mostrarlo en Argentina es inocuo — y esconderlo dejaría a España sin poder
// aislar sus domiciliados, que es justamente para lo que se pidió el método.
const paymentMethodFilterOptions = [
  { label: 'Todos', value: undefined as PaymentMethod | undefined },
  ...PAYMENT_METHOD_FILTER_OPTIONS,
];

// -- WhatsApp contact --------------------------------------------------------

function contactMember(phone: string | null) {
  if (!phone) return;
  const cleaned = phone.replace(/\D/g, '');
  window.open(`https://wa.me/${cleaned}`, '_blank');
}

// -- Download helper ---------------------------------------------------------

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ============================================================================
// ACCESOS TAB
// ============================================================================

const now = new Date();
const accessDateFrom = ref(toIsoDate(getMonthStart(now)));
const accessDateTo = ref(toIsoDate(getMonthEnd(now)));
const accessPresetLabel = ref('Este mes');
const showAccessCustomRange = ref(false);
const accessCustomFrom = ref(accessDateFrom.value);
const accessCustomTo = ref(accessDateTo.value);
const accessSearch = ref('');
const accessSource = ref<string | undefined>(undefined);
const accessRows = ref<AccessReportRow[]>([]);
const loadingAccess = ref(false);
const exportingAccess = ref(false);
const accessPagination = ref({
  page: 1,
  rowsPerPage: 20,
  rowsNumber: 0,
  sortBy: null as string | null,
  descending: false,
});

const accessDateLabel = computed(() => {
  if (accessPresetLabel.value) return accessPresetLabel.value;
  return `${accessDateFrom.value} - ${accessDateTo.value}`;
});

function applyAccessPreset(preset: DatePreset) {
  const range = preset.getRange();
  accessDateFrom.value = range.dateFrom;
  accessDateTo.value = range.dateTo;
  accessPresetLabel.value = preset.label;
  showAccessCustomRange.value = false;
  fetchAccessData();
}

function applyAccessCustomRange() {
  accessDateFrom.value = accessCustomFrom.value;
  accessDateTo.value = accessCustomTo.value;
  accessPresetLabel.value = '';
  fetchAccessData();
}

const accessColumns: QTableColumn[] = [
  {
    name: 'checkedInAt',
    label: 'Fecha/Hora',
    field: 'checkedInAt',
    align: 'left',
    format: (val: string) => formatDateTime(val),
  },
  { name: 'memberName', label: 'Miembro', field: 'memberName', align: 'left' },
  { name: 'branchName', label: 'Sede', field: 'branchName', align: 'left' },
  {
    name: 'source',
    label: 'Fuente',
    field: 'source',
    align: 'left',
    format: (val: string) => sourceLabels[val as AttendanceSource] ?? val,
  },
  {
    name: 'scheduleSlot',
    label: 'Turno',
    field: 'scheduleSlot',
    align: 'left',
    format: (val: string | null) => val ?? '-',
  },
];

async function fetchAccessData() {
  loadingAccess.value = true;
  try {
    const result = await reportsApi.getAccessLog({
      branchId: selectedBranchId.value,
      country: countryScope.value,
      dateFrom: accessDateFrom.value,
      dateTo: accessDateTo.value,
      search: accessSearch.value || undefined,
      source: accessSource.value as 'qr' | 'manual' | 'wellhub' | undefined,
      page: accessPagination.value.page,
      limit: accessPagination.value.rowsPerPage,
    });
    accessRows.value = result.rows;
    accessPagination.value.rowsNumber = result.total;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error fetching access report', { error: message });
  } finally {
    loadingAccess.value = false;
  }
}

function onAccessRequest(props: Parameters<NonNullable<QTableProps['onRequest']>>[0]) {
  accessPagination.value.page = props.pagination.page ?? 1;
  accessPagination.value.rowsPerPage = props.pagination.rowsPerPage ?? 20;
  fetchAccessData();
}

async function onExportAccess() {
  exportingAccess.value = true;
  try {
    const blob = await reportsApi.exportAccessLog({
      branchId: selectedBranchId.value,
      country: countryScope.value,
      dateFrom: accessDateFrom.value,
      dateTo: accessDateTo.value,
      search: accessSearch.value || undefined,
      source: accessSource.value as 'qr' | 'manual' | 'wellhub' | undefined,
    });
    const today = new Date().toISOString().split('T')[0];
    downloadBlob(blob, `reportes-accesos-${today}.xlsx`);
    $q.notify({ type: 'positive', message: 'Exportacion completada' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error exporting access report', { error: message });
    $q.notify({ type: 'negative', message: 'Error al exportar' });
  } finally {
    exportingAccess.value = false;
  }
}

// ============================================================================
// ASISTENCIA TAB (Phase 117 — operativo para gestion)
// ============================================================================

const attendanceData = ref<AttendanceAnalytics | null>(null);
const uniqueMembersData = ref<UniqueMembersMetric | null>(null);
const checkInAdoptionData = ref<CheckInAdoptionRow[] | null>(null);
const loadingAttendance = ref(false);

// No date picker on this tab — unique members use fixed 7/14/30 windows and
// the rest defaults to the current month (engagement/adoption are point-in-time).
const asistenciaFilters = computed<AnalyticsFilters>(() => ({
  branchId: selectedBranchId.value,
  country: countryScope.value,
  dateFrom: toIsoDate(getMonthStart(new Date())),
  dateTo: toIsoDate(getMonthEnd(new Date())),
}));

async function fetchAttendanceData() {
  loadingAttendance.value = true;
  try {
    // Unique members (D-11) and check-in adoption (D-13) are fetched
    // alongside the base attendance analytics.
    const [attendance, unique, adoption] = await Promise.all([
      analyticsApi.getAttendanceAnalytics(asistenciaFilters.value),
      analyticsApi.getUniqueMembers(asistenciaFilters.value),
      analyticsApi.getCheckInAdoption(asistenciaFilters.value),
    ]);
    attendanceData.value = attendance;
    uniqueMembersData.value = unique;
    checkInAdoptionData.value = adoption;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error fetching attendance analytics', { error: message });
  } finally {
    loadingAttendance.value = false;
  }
}

// ============================================================================
// COBROS TAB
// ============================================================================

const chargesDateFrom = ref(toIsoDate(getMonthStart(now)));
const chargesDateTo = ref(toIsoDate(getMonthEnd(now)));
const chargesPresetLabel = ref('Este mes');
const showChargesCustomRange = ref(false);
const chargesCustomFrom = ref(chargesDateFrom.value);
const chargesCustomTo = ref(chargesDateTo.value);
const chargesSearch = ref('');
const chargesPaymentMethod = ref<LegacyPaymentMethod | undefined>(undefined);
const chargesRows = ref<ChargeReportRow[]>([]);
const loadingCharges = ref(false);
const exportingCharges = ref(false);
const chargesPagination = ref({
  page: 1,
  rowsPerPage: 20,
  rowsNumber: 0,
  sortBy: null as string | null,
  descending: false,
});

const chargesDateLabel = computed(() => {
  if (chargesPresetLabel.value) return chargesPresetLabel.value;
  return `${chargesDateFrom.value} - ${chargesDateTo.value}`;
});

function applyChargesPreset(preset: DatePreset) {
  const range = preset.getRange();
  chargesDateFrom.value = range.dateFrom;
  chargesDateTo.value = range.dateTo;
  chargesPresetLabel.value = preset.label;
  showChargesCustomRange.value = false;
  fetchChargesData();
}

function applyChargesCustomRange() {
  chargesDateFrom.value = chargesCustomFrom.value;
  chargesDateTo.value = chargesCustomTo.value;
  chargesPresetLabel.value = '';
  fetchChargesData();
}

const chargesColumns: QTableColumn[] = [
  {
    name: 'paymentDate',
    label: 'Fecha',
    field: 'paymentDate',
    align: 'left',
    format: (val: string) => formatDate(val),
  },
  { name: 'memberName', label: 'Miembro', field: 'memberName', align: 'left' },
  { name: 'planName', label: 'Plan', field: 'planName', align: 'left' },
  {
    name: 'amount',
    label: 'Monto',
    field: 'amount',
    align: 'right',
    format: (val: number, row: ChargeReportRow) => formatRowCurrency(val, row),
  },
  {
    name: 'paymentMethod',
    label: 'Metodo',
    field: 'paymentMethod',
    align: 'left',
    format: (val: PaymentMethod) => PAYMENT_METHOD_LABELS[val] ?? val,
  },
  { name: 'recorderName', label: 'Registro', field: 'recorderName', align: 'left' },
  { name: 'estado', label: 'Estado', field: 'voidedAt', align: 'center' },
];

async function fetchChargesData() {
  loadingCharges.value = true;
  try {
    const result = await reportsApi.getChargeHistory({
      branchId: selectedBranchId.value,
      country: countryScope.value,
      dateFrom: chargesDateFrom.value,
      dateTo: chargesDateTo.value,
      search: chargesSearch.value || undefined,
      paymentMethod: chargesPaymentMethod.value,
      page: chargesPagination.value.page,
      limit: chargesPagination.value.rowsPerPage,
    });
    chargesRows.value = result.rows;
    chargesPagination.value.rowsNumber = result.total;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error fetching charges report', { error: message });
  } finally {
    loadingCharges.value = false;
  }
}

function onChargesRequest(props: Parameters<NonNullable<QTableProps['onRequest']>>[0]) {
  chargesPagination.value.page = props.pagination.page ?? 1;
  chargesPagination.value.rowsPerPage = props.pagination.rowsPerPage ?? 20;
  fetchChargesData();
}

async function onExportCharges() {
  exportingCharges.value = true;
  try {
    const blob = await reportsApi.exportChargeHistory({
      branchId: selectedBranchId.value,
      country: countryScope.value,
      dateFrom: chargesDateFrom.value,
      dateTo: chargesDateTo.value,
      search: chargesSearch.value || undefined,
      paymentMethod: chargesPaymentMethod.value,
    });
    const today = new Date().toISOString().split('T')[0];
    downloadBlob(blob, `reportes-cobros-${today}.xlsx`);
    $q.notify({ type: 'positive', message: 'Exportacion completada' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error exporting charges report', { error: message });
    $q.notify({ type: 'negative', message: 'Error al exportar' });
  } finally {
    exportingCharges.value = false;
  }
}

// ============================================================================
// VENCIMIENTOS TAB
// ============================================================================

// Date range for expirations. Default replicates the previous behaviour
// (today → today + 7 days). Built from the browser's LOCAL date to avoid the
// UTC skew that toISOString() introduces in the evening (Argentina is UTC-3).
function expiringDefaultDay(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
const expiringFrom = ref(expiringDefaultDay(0));
const expiringTo = ref(expiringDefaultDay(7));
// Off por defecto: oculta a los alumnos que ya tienen una membresia futura
// cargada de la misma categoria (ya renovaron). El backend los marca con
// hasFutureCoverage; al activarlo se muestran con el badge "Ya renovó".
const expiringIncludeRenewed = ref(false);
const expiringRows = ref<ExpiringReportRow[]>([]);
const loadingExpiring = ref(false);
const exportingExpiring = ref(false);

const expiringColumns: QTableColumn[] = [
  { name: 'memberName', label: 'Miembro', field: 'memberName', align: 'left' },
  { name: 'branchName', label: 'Sucursal', field: 'branchName', align: 'left' },
  { name: 'planName', label: 'Plan', field: 'planName', align: 'left' },
  {
    name: 'endDate',
    label: 'Vence',
    field: 'endDate',
    align: 'left',
    format: (val: string) => formatDate(val),
  },
  { name: 'daysRemaining', label: 'Dias restantes', field: 'daysRemaining', align: 'center' },
  {
    name: 'phone',
    label: 'Telefono',
    field: 'phone',
    align: 'left',
    format: (val: string | null) => val ?? '-',
  },
  { name: 'acciones', label: 'Acciones', field: 'userId', align: 'center' },
];

async function fetchExpiringData() {
  loadingExpiring.value = true;
  try {
    expiringRows.value = await reportsApi.getExpiringMemberships({
      branchId: selectedBranchId.value,
      country: countryScope.value,
      dateFrom: expiringFrom.value || undefined,
      dateTo: expiringTo.value || undefined,
      includeRenewed: expiringIncludeRenewed.value,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error fetching expiring report', { error: message });
  } finally {
    loadingExpiring.value = false;
  }
}

async function onExportExpiring() {
  exportingExpiring.value = true;
  try {
    const blob = await reportsApi.exportExpiringMemberships({
      branchId: selectedBranchId.value,
      country: countryScope.value,
      dateFrom: expiringFrom.value || undefined,
      dateTo: expiringTo.value || undefined,
      includeRenewed: expiringIncludeRenewed.value,
    });
    const today = new Date().toISOString().split('T')[0];
    downloadBlob(blob, `reportes-vencimientos-${today}.xlsx`);
    $q.notify({ type: 'positive', message: 'Exportacion completada' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error exporting expiring report', { error: message });
    $q.notify({ type: 'negative', message: 'Error al exportar' });
  } finally {
    exportingExpiring.value = false;
  }
}

// ============================================================================
// INACTIVOS TAB
// ============================================================================

// Mismos defaults que la API y la pelotita (DEFAULT_ABSENCE_DAYS y DEFAULT_ABSENCE_MAX_DAYS
// en reports/absences.ts). Los dos campos cambian lo que muestra la lista y su Excel; la
// pelotita cuenta siempre la ventana por defecto.
const INACTIVE_DEFAULT_MIN_DAYS = 14;
const INACTIVE_DEFAULT_MAX_DAYS = 30;
// Mismo valor que NEW_MEMBER_ABSENCE_DAYS en reports/absences.ts (aviso temprano de nuevos).
const INACTIVE_NEW_MEMBER_DAYS = 7;
// Un campo numérico vacío llega como '' (por eso el tipo no es solo number).
const inactiveMinDays = ref<number | string | null>(INACTIVE_DEFAULT_MIN_DAYS);
const inactiveMaxDays = ref<number | string | null>(INACTIVE_DEFAULT_MAX_DAYS);

function toPositiveInt(value: number | string | null): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 ? value : null;
}

/**
 * Ventana lista para mandarle a la API, o null si falta un número o el "hasta" es menor
 * que el "desde" (la API lo rechaza con 400): en ese caso no se pide nada y se marca el campo.
 */
const inactiveWindow = computed<{ daysThreshold: number; maxDays: number } | null>(() => {
  const minDays = toPositiveInt(inactiveMinDays.value);
  const maxDays = toPositiveInt(inactiveMaxDays.value);
  if (minDays === null || maxDays === null || maxDays < minDays) return null;
  return { daysThreshold: minDays, maxDays };
});
// Fila cuyo contador se está guardando (evita dos clics seguidos sobre la misma).
const savingInactiveUserId = ref<number | null>(null);
const inactiveRows = ref<InactiveReportRow[]>([]);
const loadingInactive = ref(false);
const exportingInactive = ref(false);

const inactiveColumns: QTableColumn[] = [
  { name: 'memberName', label: 'Miembro', field: 'memberName', align: 'left' },
  { name: 'planName', label: 'Plan', field: 'planName', align: 'left' },
  {
    name: 'lastCheckIn',
    label: 'Ultima asistencia',
    field: 'lastCheckIn',
    align: 'left',
    format: (val: string | null) => (val ? formatDate(val) : 'Sin registros'),
  },
  { name: 'daysSinceCheckIn', label: 'Días sin venir', field: 'daysSinceCheckIn', align: 'center' },
  {
    name: 'painPoint',
    label: '¿Qué no te funcionó?',
    field: 'painPoint',
    align: 'left',
    format: (val: string | null | undefined) => painPointLabel(val),
  },
  // El teléfono lleva el botón de copiar: gestión copia y pega el número en vez de usar el
  // link a WhatsApp (la columna Acciones con ese link se sacó, 2026-12-17).
  { name: 'phone', label: 'Teléfono', field: 'phone', align: 'left' },
  { name: 'mensajes', label: 'Mensajes', field: 'messageCount', align: 'center' },
  {
    name: 'observacion',
    label: 'Observación',
    field: (row: InactiveReportRow) => row.lastNote?.content ?? '',
    align: 'left',
  },
];

// Lista de nuevos: las mismas columnas más el día de su primer mes, después del plan.
const inactiveNewColumns: QTableColumn[] = [
  ...inactiveColumns.slice(0, 2),
  {
    name: 'firstMonthDay',
    label: 'Primer mes',
    field: 'firstMonthDay',
    align: 'center',
    format: (val: number | null) => (val === null ? '-' : `día ${val}`),
  },
  ...inactiveColumns.slice(2),
];

// La API devuelve las dos listas juntas: los nuevos traen su día del primer mes. El buscador
// filtra las filas ya cargadas (no vuelve a pedir nada a la API).
const inactiveSearch = ref<string | null>('');
const inactiveHasSearch = computed(() => (inactiveSearch.value ?? '').trim() !== '');
const inactiveSearchedRows = computed(() =>
  filterRenewalsBySearch(inactiveRows.value, inactiveSearch.value)
);
const inactiveNewRows = computed(() =>
  inactiveSearchedRows.value.filter((r) => r.firstMonthDay !== null)
);
const inactiveRestRows = computed(() =>
  inactiveSearchedRows.value.filter((r) => r.firstMonthDay === null)
);

async function fetchInactiveData() {
  const range = inactiveWindow.value;
  if (range === null) return;
  loadingInactive.value = true;
  try {
    inactiveRows.value = await reportsApi.getInactiveMembers({
      branchId: selectedBranchId.value,
      country: countryScope.value,
      ...range,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error fetching inactive report', { error: message });
  } finally {
    loadingInactive.value = false;
  }
}

/**
 * Contador de mensajes de la ausencia actual. Si el socio volvió a venir desde que se
 * cargó la lista (409), se avisa y se recarga: ya no corresponde anotarle mensajes.
 */
async function onInactiveMessageSet(row: InactiveReportRow, messageCount: number) {
  savingInactiveUserId.value = row.userId;
  try {
    const updated = await reportsApi.updateInactiveFollowup(row.userId, {
      absentSince: row.absentSince,
      messageCount,
    });
    row.messageCount = updated.messageCount;
    row.lastMessageAt = updated.lastMessageAt;
    void adminStore.fetchInactivePendingCount();
  } catch (err: unknown) {
    if (isAxiosError(err) && err.response?.status === 409) {
      $q.notify({ type: 'info', message: 'Volvió a venir: se actualizó la lista' });
      void fetchInactiveData();
      void adminStore.fetchInactivePendingCount();
      return;
    }
    log.error('Error guardando mensajes de ausente', {
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({ type: 'negative', message: 'No se pudo guardar' });
  } finally {
    savingInactiveUserId.value = null;
  }
}

/**
 * Guarda la observación como nota nueva de la ficha y la muestra en la fila. false = falló:
 * el borrador queda abierto para no perder lo escrito.
 */
async function onInactiveNoteSave(row: InactiveReportRow, content: string): Promise<boolean> {
  try {
    const note = await reportsApi.addInactiveNote(row.userId, content);
    row.lastNote = {
      content: note.content,
      createdAt: note.createdAt,
      authorName: note.authorName || null,
    };
    $q.notify({ type: 'positive', message: 'Observación guardada', timeout: 1500 });
    return true;
  } catch (err: unknown) {
    log.error('Error guardando observación de ausente', {
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({
      type: 'negative',
      message: extractError(err, 'No se pudo guardar la observación'),
    });
    return false;
  }
}

async function onExportInactive() {
  const range = inactiveWindow.value;
  if (range === null) return;
  exportingInactive.value = true;
  try {
    const blob = await reportsApi.exportInactiveMembers({
      branchId: selectedBranchId.value,
      country: countryScope.value,
      ...range,
    });
    const today = new Date().toISOString().split('T')[0];
    downloadBlob(blob, `reportes-sin-asistencia-${today}.xlsx`);
    $q.notify({ type: 'positive', message: 'Exportacion completada' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error exporting inactive report', { error: message });
    $q.notify({ type: 'negative', message: 'Error al exportar' });
  } finally {
    exportingInactive.value = false;
  }
}

// ============================================================================
// CONVERSION TAB (Phase 102-07)
// ============================================================================

const conversionReport = ref<TrialConversionReport | null>(null);
const loadingConversion = ref(false);
const conversionDateFrom = ref(toIsoDate(getDaysAgo(new Date(), 30)));
const conversionDateTo = ref(toIsoDate(new Date()));

const conversionDateLabel = computed(
  () => `${conversionDateFrom.value} — ${conversionDateTo.value}`
);

interface ConversionDatePreset {
  label: string;
  getRange: () => { dateFrom: string; dateTo: string };
}

const conversionDatePresets: ConversionDatePreset[] = [
  {
    label: 'Últimos 30 días',
    getRange: () => ({
      dateFrom: toIsoDate(getDaysAgo(new Date(), 30)),
      dateTo: toIsoDate(new Date()),
    }),
  },
  {
    label: 'Últimos 90 días',
    getRange: () => ({
      dateFrom: toIsoDate(getDaysAgo(new Date(), 90)),
      dateTo: toIsoDate(new Date()),
    }),
  },
  {
    label: 'Este mes',
    getRange: () => ({
      dateFrom: toIsoDate(getMonthStart(new Date())),
      dateTo: toIsoDate(getMonthEnd(new Date())),
    }),
  },
  {
    label: 'Desde siempre',
    getRange: () => ({ dateFrom: '2020-01-01', dateTo: toIsoDate(new Date()) }),
  },
];

function getDaysAgo(from: Date, days: number): Date {
  const d = new Date(from);
  d.setDate(d.getDate() - days);
  return d;
}

function applyConversionPreset(preset: ConversionDatePreset) {
  const range = preset.getRange();
  conversionDateFrom.value = range.dateFrom;
  conversionDateTo.value = range.dateTo;
  void fetchConversionData();
}

function formatPct(value: number): string {
  return `${value.toFixed(1)}%`;
}

const branchBreakdownColumns: QTableColumn[] = [
  { name: 'branchName', label: 'Sede', field: 'branchName', align: 'left' },
  { name: 'trialsCount', label: 'Leads', field: 'trialsCount', align: 'center' },
  {
    name: 'convertedCount',
    label: 'Convertidos',
    field: 'convertedCount',
    align: 'center',
  },
  {
    name: 'conversionRatePct',
    label: 'Conversión',
    field: 'conversionRatePct',
    align: 'right',
    format: (v: number) => formatPct(v),
  },
];

const hourBreakdownColumns: QTableColumn[] = [
  { name: 'hour', label: 'Hora', field: 'hour', align: 'left' },
  { name: 'trialsCount', label: 'Leads', field: 'trialsCount', align: 'center' },
  {
    name: 'convertedCount',
    label: 'Convertidos',
    field: 'convertedCount',
    align: 'center',
  },
  {
    name: 'conversionRatePct',
    label: 'Conversión',
    field: 'conversionRatePct',
    align: 'right',
    format: (v: number) => formatPct(v),
  },
];

const shiftBreakdownColumns: QTableColumn[] = [
  {
    name: 'shift',
    label: 'Turno',
    field: 'shift',
    align: 'left',
    format: (v: string) => (v === 'TM' ? 'Mañana (TM)' : 'Tarde (TT)'),
  },
  { name: 'trialsCount', label: 'Leads', field: 'trialsCount', align: 'center' },
  {
    name: 'convertedCount',
    label: 'Convertidos',
    field: 'convertedCount',
    align: 'center',
  },
  {
    name: 'conversionRatePct',
    label: 'Conversión',
    field: 'conversionRatePct',
    align: 'right',
    format: (v: number) => formatPct(v),
  },
];

const pendingLeadsColumns: QTableColumn[] = [
  {
    name: 'memberName',
    label: 'Lead',
    field: (r: { firstName: string; lastName: string }) => `${r.firstName} ${r.lastName}`.trim(),
    align: 'left',
  },
  { name: 'branchName', label: 'Sede', field: 'branchName', align: 'left' },
  {
    name: 'trialDate',
    label: 'Fecha trial',
    field: 'trialDate',
    align: 'left',
    format: (val: string) => formatDate(val),
  },
  {
    name: 'daysSinceTrial',
    label: 'Días desde trial',
    field: 'daysSinceTrial',
    align: 'center',
  },
  {
    name: 'phone',
    label: 'Teléfono',
    field: 'phone',
    align: 'left',
    format: (val: string | null) => val ?? '-',
  },
  { name: 'acciones', label: 'Acciones', field: 'userId', align: 'center' },
];

async function fetchConversionData() {
  loadingConversion.value = true;
  try {
    conversionReport.value = await reportsApi.getTrialConversion({
      branchId: selectedBranchId.value,
      country: countryScope.value,
      dateFrom: conversionDateFrom.value,
      dateTo: conversionDateTo.value,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error fetching trial conversion report', { error: message });
  } finally {
    loadingConversion.value = false;
  }
}

// ============================================================================
// TAB DATA FETCHING
// ============================================================================

async function fetchTabData() {
  switch (activeTab.value) {
    case 'accesos':
      await fetchAccessData();
      break;
    case 'asistencia':
      await fetchAttendanceData();
      break;
    case 'cobros':
      await fetchChargesData();
      break;
    case 'vencimientos':
      await fetchExpiringData();
      break;
    case 'inactivos':
      await fetchInactiveData();
      break;
    case 'conversion':
      await fetchConversionData();
      break;
  }
}

// -- Tab change: lazy load ---------------------------------------------------

watch(activeTab, () => {
  fetchTabData();
});

// -- Lifecycle ---------------------------------------------------------------

onMounted(async () => {
  // Refresca las pelotitas de SP de app e invitados (badges de las tabs) al entrar a Reportes,
  // sin depender de que el layout ya la haya cargado.
  void adminStore.fetchAppTrialsPendingCount();
  if (invitationsTabVisible.value) void adminStore.fetchInvitationsPendingCount();
  void adminStore.fetchInactivePendingCount();
  await fetchBranches();
  await fetchTabData();
});

onUnmounted(() => {
  reportsApi.cleanup();
  analyticsApi.cleanup();
  membersApi.cleanup();
});
</script>
