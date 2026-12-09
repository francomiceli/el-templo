<template>
  <q-page class="cobros-page q-pa-md">
    <!-- ════════════ PORTADA (step 0) ════════════ -->
    <div v-if="currentStep === 0" class="cobros-portada">
      <!-- Page title -->
      <div class="text-h5 q-mb-md">Cobros</div>

      <!-- Primary CTA: enter the 4-step flow -->
      <q-btn
        color="primary"
        size="lg"
        no-caps
        unelevated
        icon="add"
        label="Registrar cobro"
        class="cobros-cta q-mb-lg"
        @click="startCobro"
      />

      <!-- Historial de cobros — agrupado por día (fecha en el header, hora por fila).
           El endpoint devuelve los últimos 50 cobros (histórico), no "de hoy". -->
      <div v-if="loadingMyLoads" class="q-gutter-sm">
        <q-skeleton v-for="n in 3" :key="n" type="rect" height="56px" />
      </div>

      <q-card v-else-if="myLoads.length === 0" bordered flat>
        <q-card-section class="text-center text-grey-6 q-py-lg">
          <q-icon name="receipt_long" size="md" class="q-mb-sm" />
          <div class="text-body1">
            {{
              isCoachUser ? 'Todavía no registraste cobros' : 'Todavía no hay cobros registrados'
            }}
          </div>
          <div class="text-subtitle2 text-weight-regular text-grey-7">
            Cuando se registre un cobro, va a aparecer acá con su fecha y hora.
          </div>
        </q-card-section>
      </q-card>

      <template v-else>
        <div v-for="group in groupedLoads" :key="group.key" class="q-mb-md">
          <q-item-label
            header
            class="cobros-day-header bg-summary-surface text-body1 text-weight-bold q-py-sm"
          >
            {{ group.label }}
          </q-item-label>
          <q-list bordered separator class="rounded-borders">
            <q-item v-for="ticket in group.rows" :key="ticket.id">
              <q-item-section>
                <q-item-label>{{ ticket.memberName }}</q-item-label>
                <div class="text-subtitle2 text-weight-regular text-grey-7">
                  <q-icon name="schedule" size="xs" class="q-mr-xs" />{{
                    formatTime(ticket.createdAt)
                  }}
                  · {{ ticketConcept(ticket) }}
                  <!-- Roles no-coach ven el listado completo → mostrar quién cargó. -->
                  <template v-if="!isCoachUser"> · {{ ticket.recorderName }}</template>
                </div>
                <div class="q-mt-xs q-gutter-xs">
                  <q-badge
                    :color="methodColor(ticket.paymentMethod)"
                    :label="methodLabel(ticket.paymentMethod)"
                  />
                  <!-- WR-03: una fila anulada ya no se muestra "Pendiente".
                       (La distinción Validado-vs-Pendiente necesita exponer
                       validationStatus en el endpoint del listado — backend,
                       fuera de este gap-closure frontend-only.) -->
                  <q-badge v-if="ticket.voidedAt != null" color="negative" label="Anulado" />
                  <q-badge v-else color="warning" label="Pendiente" />
                  <q-badge
                    v-if="createdNewTicketIds.has(ticket.id)"
                    color="primary"
                    label="Nuevo"
                  />
                </div>
              </q-item-section>
              <q-item-section side top>
                <div class="text-h6">{{ formatPrice(ticket.amount, ticket.currency) }}</div>
              </q-item-section>
            </q-item>
          </q-list>
        </div>
      </template>
    </div>

    <!-- ════════════ WIZARD (steps 1..4) ════════════ -->
    <div v-else class="cobros-wizard">
      <!-- Progress header on the secondary band -->
      <div class="cobros-progress bg-summary-surface q-px-md q-py-sm">
        <div class="row items-center no-wrap">
          <q-btn flat round dense icon="arrow_back" aria-label="Volver" @click="goBack">
            <span v-if="$q.screen.gt.sm" class="q-ml-xs text-body1">Volver</span>
          </q-btn>

          <!-- Desktop: numbered steps -->
          <div v-if="$q.screen.gt.sm" class="row items-center q-gutter-md q-ml-md">
            <div v-for="(label, i) in STEP_LABELS" :key="i" class="row items-center no-wrap">
              <q-icon v-if="currentStep > i + 1" name="check_circle" color="primary" size="24px" />
              <span
                v-else
                class="cobros-step-num"
                :class="currentStep === i + 1 ? 'is-current' : 'is-future'"
                >{{ i + 1 }}</span
              >
              <span class="q-ml-xs text-body1" :class="stepLabelClass(i + 1)">{{ label }}</span>
            </div>
          </div>

          <!-- Mobile: Paso n de 4 + current label -->
          <div v-else class="col q-ml-sm">
            <div class="text-body1 text-weight-regular">
              Paso {{ currentStep }} de 4 · {{ STEP_LABELS[currentStep - 1] }}
            </div>
          </div>
        </div>

        <q-linear-progress
          v-if="!$q.screen.gt.sm"
          :value="currentStep / 4"
          size="4px"
          color="primary"
          class="q-mt-sm"
        />
      </div>

      <!-- Mobile: compact summary header (socio + running total), tap to expand -->
      <q-expansion-item
        v-if="!$q.screen.gt.sm"
        dense
        class="bg-summary-surface"
        :label="resumenSocio || '—'"
        :caption="formatPrice(amount ?? 0, resumenCurrency)"
      >
        <CobroResumen
          :socio="resumenSocio"
          :sede="resumenSede"
          :que-secobra="resumenQueSecobra"
          :como-paga="resumenComoPaga"
          :total="amount"
          :currency="resumenCurrency"
          :debt-warning="resumenDebtWarning"
        />
      </q-expansion-item>

      <!-- Body -->
      <div
        class="cobros-body q-mt-md"
        :class="$q.screen.gt.sm ? 'row no-wrap cobros-body--desktop' : ''"
      >
        <!-- LEFT: active step body -->
        <div class="cobros-step-col">
          <transition :name="reducedMotion ? 'cobro-fade' : transitionName" mode="out-in">
            <div :key="currentStep" class="cobros-step-body">
              <!-- ─── Step 1: Socio ─── -->
              <template v-if="currentStep === 1">
                <div class="text-h5 q-mb-md">Socio</div>

                <!-- Visitantes de otra sede (feat/admin-sede-visitantes, Franco
                     2026-09-26): flag EXPLÍCITO, apagado por default — el
                     buscador no cruza de sede salvo que el admin lo pida. -->
                <q-toggle
                  v-if="isAdminSede"
                  v-model="searchOtherBranches"
                  label="Buscar en otras sedes (visitante)"
                  color="primary"
                  dense
                  class="q-mb-sm"
                />

                <q-select
                  v-model="selectedMember"
                  :options="memberSearchResults"
                  option-value="id"
                  option-label="displayLabel"
                  label="Buscar socio (nombre o DNI)"
                  outlined
                  use-input
                  clearable
                  input-debounce="300"
                  :loading="searchingMembers"
                  @filter="onMemberSearch"
                  @update:model-value="onMemberSelected"
                >
                  <template #no-option>
                    <q-item>
                      <q-item-section class="text-grey-5 text-italic">
                        {{
                          searchOtherBranches && searchQuery.trim().length < 3
                            ? 'Escribí el DNI completo o al menos 3 letras del nombre'
                            : searchQuery
                              ? 'Sin resultados'
                              : 'Escribí para buscar'
                        }}
                      </q-item-section>
                    </q-item>
                  </template>
                  <template #option="scope">
                    <q-item v-bind="scope.itemProps">
                      <q-item-section>
                        <q-item-label>
                          {{ scope.opt.displayLabel }}
                          <q-badge
                            v-if="scope.opt.isWellhub"
                            :color="WELLHUB_COLOR"
                            :label="WELLHUB_LABEL"
                            class="q-ml-xs"
                          />
                        </q-item-label>
                        <q-item-label v-if="scope.opt.planLabel" caption>
                          {{ scope.opt.planLabel }}
                        </q-item-label>
                      </q-item-section>
                      <q-item-section side>
                        <q-badge
                          v-if="scope.opt.isOtherBranch"
                          color="warning"
                          :label="`Visita · ${scope.opt.visitorBranchName}`"
                        />
                        <q-badge
                          v-else
                          :color="scope.opt.statusColor"
                          :label="scope.opt.statusLabel"
                        />
                      </q-item-section>
                    </q-item>
                  </template>
                </q-select>

                <!-- Visitante elegido: aviso — la ficha/historial completo NO
                     está disponible (404, otra sede); acá solo se puede
                     cobrarle. -->
                <q-banner
                  v-if="isVisitorSelected"
                  dense
                  rounded
                  class="bg-blue-1 text-grey-9 q-mt-sm"
                >
                  <template #avatar>
                    <q-icon name="info" color="primary" />
                  </template>
                  Alumno de otra sede — podés cobrarle, pero no ver su ficha completa. El cobro
                  queda imputado a tu sede.
                </q-banner>

                <!-- Nuevo alumno: crea un alumno nuevo (mini-form + Sede). -->
                <q-btn
                  v-if="!showNewStudentForm && !selectedMember"
                  outline
                  no-caps
                  color="primary"
                  icon="person_add"
                  label="Nuevo alumno"
                  class="full-width q-mt-sm"
                  @click="onNuevoAlumno"
                />

                <!-- Mini-form alumno nuevo (Nombre/Apellido/DNI + dedup). La Sede
                     se elige en el paso 2 (alta), reachable para TODA alta. -->
                <template v-if="showNewStudentForm">
                  <div class="text-body1 text-weight-bold q-mt-md">Datos del alumno</div>
                  <q-input
                    v-model="newStudent.firstName"
                    label="Nombre"
                    outlined
                    dense
                    class="q-mt-sm"
                  />
                  <q-input
                    v-model="newStudent.lastName"
                    label="Apellido"
                    outlined
                    dense
                    class="q-mt-sm"
                  />
                  <q-input
                    v-model="newStudent.dni"
                    label="DNI"
                    inputmode="numeric"
                    outlined
                    dense
                    class="q-mt-sm"
                    :rules="[dniRule]"
                    :loading="dedupChecking"
                    @blur="onDniBlur"
                  />

                  <!-- Dedup por DNI: si matchea, ofrecer cargar sobre el existente -->
                  <q-banner v-if="dedupMatch" dense rounded class="bg-warning text-dark q-mt-sm">
                    <template #avatar>
                      <q-icon name="warning" color="dark" />
                    </template>
                    Ya existe un alumno con ese DNI: {{ dedupMatchName }}. Se cargará sobre ese
                    alumno.
                    <template #action>
                      <q-btn flat dense no-caps label="Usar ese alumno" @click="onUsarExistente" />
                    </template>
                  </q-banner>
                </template>

                <!-- Deuda del socio (POS-01): aviso destacado bajo el socio elegido. -->
                <q-banner
                  v-if="(autocompletar?.outstanding ?? 0) > 0"
                  dense
                  rounded
                  class="bg-warning text-dark q-mt-md"
                >
                  <template #avatar>
                    <q-icon name="warning" color="dark" />
                  </template>
                  Debe
                  {{
                    formatPrice(autocompletar?.outstanding ?? 0, autocompletar?.currency ?? 'ARS')
                  }}
                  <span v-if="autocompletar?.planName"> — Plan {{ autocompletar.planName }}</span>
                </q-banner>

                <!-- Plan vigente sin deuda: el operador tiene que ver QUÉ plan
                     está por cobrar y hasta cuándo está cubierto, no sólo
                     "Activa" (UAT caja/cobros 2026-07-21). -->
                <q-banner
                  v-else-if="autocompletar?.hasRenewable && autocompletar.planName"
                  dense
                  rounded
                  class="bg-grey-2 text-dark q-mt-md"
                >
                  <template #avatar>
                    <q-icon name="card_membership" color="primary" />
                  </template>
                  Plan {{ autocompletar.planName }}
                  <span v-if="autocompletar.currentEndDate">
                    — vence el {{ formatDate(autocompletar.currentEndDate) }}
                  </span>
                </q-banner>
              </template>

              <!-- ─── Step 2: ¿Qué se cobra? ─── -->
              <template v-else-if="currentStep === 2">
                <div class="text-h5 q-mb-md">¿Qué se cobra?</div>

                <!-- Asociación (D-01, sin toggle de modo): 3 opciones como pregunta. -->
                <q-list bordered separator class="rounded-borders q-mb-md">
                  <q-item
                    v-for="opt in associationOptions"
                    :key="opt.value"
                    clickable
                    v-ripple
                    class="q-py-md"
                    :active="mode === opt.value"
                    active-class="bg-primary text-white"
                    :disable="isAssociationDisabled(opt.value)"
                    @click="onSelectAssociation(opt.value)"
                  >
                    <q-item-section avatar>
                      <q-icon :name="opt.icon" />
                    </q-item-section>
                    <q-item-section>
                      <q-item-label>{{ opt.label }}</q-item-label>
                      <div
                        class="text-subtitle2 text-weight-regular"
                        :class="mode === opt.value ? 'text-white' : 'text-grey-7'"
                      >
                        {{
                          isAssociationDisabled(opt.value)
                            ? associationDisabledHint(opt.value)
                            : opt.hint
                        }}
                      </div>
                    </q-item-section>
                  </q-item>
                </q-list>

                <!-- (a) Renovar plan vigente -->
                <template v-if="mode === 'renew'">
                  <template v-if="autocompletando">
                    <q-skeleton type="text" />
                    <q-skeleton type="text" />
                  </template>
                  <template v-else-if="autocompletar && !autocompletar.hasRenewable">
                    <div class="text-subtitle2 text-weight-regular text-warning q-mb-xs">
                      Este socio no tiene un plan activo para cobrar.
                    </div>
                    <q-btn
                      flat
                      dense
                      no-caps
                      color="primary"
                      icon="person_add"
                      label="Asignarle un plan"
                      @click="onSelectAssociation('alta')"
                    />
                  </template>
                  <template v-else-if="autocompletar">
                    <q-input
                      :model-value="autocompletar.planName ?? ''"
                      label="Plan vigente"
                      outlined
                      readonly
                    />
                  </template>
                </template>

                <!-- (b) Asignar plan nuevo: grilla por tier + Zero + turnos fixed -->
                <template v-else-if="mode === 'alta'">
                  <!-- Sede del alta (CR-01): editable para TODA alta (socio
                       existente Y alumno nuevo). Es el branchId que se persiste
                       en la suscripción y en el cargo del plan. -->
                  <q-select
                    v-model="sucursalId"
                    :options="branchOptions"
                    option-value="id"
                    option-label="name"
                    emit-value
                    map-options
                    outlined
                    label="Sede"
                    class="q-mb-md"
                    @update:model-value="onSucursalChange"
                  >
                    <template #prepend>
                      <q-icon name="place" color="primary" />
                    </template>
                  </q-select>

                  <div v-if="loadingPlans" class="q-gutter-sm">
                    <q-skeleton v-for="n in 3" :key="n" type="rect" height="56px" />
                  </div>
                  <div
                    v-else-if="plans.length === 0"
                    class="text-grey-5 text-italic q-pa-md text-center"
                  >
                    No hay planes activos para esta sede.
                  </div>
                  <template v-else>
                    <!-- Filtro por tipo: colapsa el catálogo al grupo que se
                         está cobrando (UAT caja/cobros 2026-07-21). Se oculta
                         si hay un solo grupo — no aporta nada. -->
                    <q-btn-toggle
                      v-if="planGroupTabs.length > 1"
                      v-model="planGroupFilter"
                      :options="planGroupTabs"
                      no-caps
                      unelevated
                      spread
                      toggle-color="primary"
                      color="grey-3"
                      text-color="grey-8"
                      class="q-mb-sm rounded-borders"
                    />
                    <!-- Fase 177 (D-01/D-02): tab paquete = 2 selectores, NO
                         la grilla cruda de 18 filas. Elegir semanas+frecuencia
                         resuelve el planId real (watcher en el script) y el
                         precio se lee en vivo de ese plan — nunca se calcula
                         acá. -->
                    <template v-if="planGroupFilter === 'paquete'">
                      <div class="row q-col-gutter-sm q-mb-sm">
                        <div class="col-6">
                          <q-select
                            v-model="paqueteSemanas"
                            :options="PAQUETE_SEMANAS_OPTIONS"
                            option-value="value"
                            option-label="label"
                            emit-value
                            map-options
                            outlined
                            label="Semanas"
                          />
                        </div>
                        <div class="col-6">
                          <q-select
                            v-model="paqueteFrecuencia"
                            :options="PAQUETE_FRECUENCIA_OPTIONS"
                            option-value="value"
                            option-label="label"
                            emit-value
                            map-options
                            outlined
                            label="Clases/semana"
                          />
                        </div>
                      </div>
                      <q-card
                        v-if="resolvedPaquetePlan"
                        bordered
                        flat
                        class="q-pa-md bg-primary text-white"
                      >
                        <div class="text-subtitle1 text-weight-bold">
                          {{ resolvedPaquetePlan.name }}
                        </div>
                        <div class="text-caption">
                          {{ paqueteSemanas }} sem · {{ paqueteFrecuencia }}/sem ·
                          {{ paqueteTotalClases }} clases en total
                        </div>
                        <div class="text-h6 q-mt-xs">
                          {{
                            formatPrice(
                              resolvedPaquetePlan.priceRegular,
                              resolvedPaquetePlan.currency
                            )
                          }}
                        </div>
                      </q-card>
                      <div v-else class="text-negative text-italic q-pa-md text-center">
                        No hay un paquete configurado para esa combinación en esta sede.
                      </div>
                    </template>

                    <template v-else>
                      <div
                        v-if="plansByTier.length === 0"
                        class="text-grey-5 text-italic q-pa-md text-center"
                      >
                        No hay planes de este tipo para esta sede.
                      </div>
                      <div v-for="tier in plansByTier" :key="tier.tier" class="q-mb-sm">
                        <q-badge
                          :color="tierColor(tier.tier)"
                          :label="tierLabel(tier.tier)"
                          class="q-mb-xs"
                        />
                        <q-list bordered separator class="rounded-borders">
                          <q-item
                            v-for="plan in tier.plans"
                            :key="plan.id"
                            clickable
                            v-ripple
                            class="q-py-md"
                            :active="selectedPlan?.id === plan.id"
                            active-class="bg-primary text-white"
                            @click="selectPlan(plan)"
                          >
                            <q-item-section>
                              <q-item-label>{{ plan.name }}</q-item-label>
                              <div
                                class="text-subtitle2 text-weight-regular"
                                :class="selectedPlan?.id === plan.id ? 'text-white' : 'text-grey-7'"
                              >
                                {{ plan.durationDays }} días · {{ planClassesLabel(plan) }}
                              </div>
                            </q-item-section>
                            <q-item-section side>
                              <div
                                class="text-weight-bold"
                                :class="selectedPlan?.id === plan.id ? 'text-white' : ''"
                              >
                                {{ formatPrice(plan.priceRegular, plan.currency) }}
                              </div>
                            </q-item-section>
                          </q-item>
                        </q-list>
                      </div>

                      <q-toggle
                        v-if="zeroPriceEnabled && !prorateToMonthEnd"
                        v-model="zeroPrice"
                        :label="ZERO_PRICE_LABEL"
                        color="positive"
                        class="q-mt-sm"
                      />

                      <!-- Prorrateo hasta fin de mes (alta): vigencia al último día
                           del mes y precio proporcional editable. Excluyente con Zero.
                           Solo en el flujo normal (no-paquete): el paquete es corto
                           plazo con precio fijo, no se prorratea. -->
                      <div v-if="selectedPlan">
                        <q-toggle
                          v-model="prorateToMonthEnd"
                          label="Prorratear hasta fin de mes"
                          color="primary"
                          class="q-mt-sm"
                          @update:model-value="onProrateToggleAlta"
                        />
                        <div v-if="prorateToMonthEnd" class="q-mt-sm" style="max-width: 240px">
                          <q-input
                            v-model.number="proratedPrice"
                            label="Precio prorrateado"
                            type="number"
                            dense
                            outlined
                            hint="Sugerido según los días restantes. Editable."
                          />
                          <div class="text-caption text-grey-7 q-mt-xs">
                            Cobra {{ prorationDays.daysCharged }} de {{ prorationDays.daysInMonth }}
                            días · vence fin de mes
                          </div>
                        </div>
                      </div>
                    </template>
                  </template>

                  <!-- Turnos: estructurado SOLO para planes fixed -->
                  <template v-if="selectedPlan">
                    <template v-if="selectedPlan.bookingMode === 'fixed'">
                      <div class="text-body1 text-weight-bold q-mt-md q-mb-xs">Turnos fijos</div>
                      <FixedSchedulePicker
                        v-model="scheduleIds"
                        :branch-id="sucursalId ?? 0"
                        :required-count="selectedPlan.classesPerWeek"
                        :allow-partial="false"
                        :multi-branch="selectedPlan.multiBranch"
                        :available-branches="multiBranchOptions"
                      />
                    </template>
                    <div v-else class="text-subtitle2 text-weight-regular text-grey-7 q-mt-sm">
                      Este plan reserva semana a semana — no se eligen turnos ahora.
                    </div>
                  </template>
                </template>

                <!-- (c) Cobro suelto: concepto + Motivo obligatorio -->
                <template v-else-if="mode === 'misc'">
                  <q-input
                    v-model="concepto"
                    type="textarea"
                    autogrow
                    label="Concepto"
                    placeholder="Ej.: clase de recuperación, ajuste, etc."
                    outlined
                  />
                  <q-select
                    v-model="miscReason"
                    :options="miscReasonOptions"
                    emit-value
                    map-options
                    label="Motivo"
                    outlined
                    class="q-mt-sm"
                  />
                  <!-- Caso German Blanco: 'sin_plan' sobre un socio con plan vigente
                       queda trabado en la bandeja (no se valida a mano). -->
                  <q-banner v-if="miscReasonMismatch" dense rounded class="bg-yellow-1 q-mt-sm">
                    <template #avatar>
                      <q-icon name="warning" color="warning" />
                    </template>
                    <div class="text-body2">
                      Este socio ya tiene plan vigente<template v-if="autocompletar?.planName">
                        ({{ autocompletar.planName }})</template
                      >. Con motivo "Sin plan activo" el cobro no se puede validar hasta asignarle
                      un plan. Si es una clase o un extra, elegí "Otro".
                    </div>
                  </q-banner>
                </template>
              </template>

              <!-- ─── Step 3: ¿Cómo se paga? ─── -->
              <template v-else-if="currentStep === 3">
                <div class="text-h5 q-mb-md">¿Cómo se paga?</div>

                <!-- CR-CAJA: sede del cobro para renovación/cobro suelto (el
                     alta ya elige la suya en el paso 2). Default = sede del
                     socio. Mueve la recaudación (branch_id del cargo) Y la
                     caja de efectivo destino. -->
                <q-select
                  v-if="mode === 'renew' || mode === 'misc'"
                  v-model="sucursalId"
                  :options="branchOptions"
                  option-value="id"
                  option-label="name"
                  emit-value
                  map-options
                  outlined
                  label="Sede del cobro"
                  class="q-mb-md"
                  @update:model-value="onSedeCobroChange"
                >
                  <template #prepend>
                    <q-icon name="place" color="primary" />
                  </template>
                </q-select>
                <!-- Caso Pato 2026-11-07: jornada en una sede, cobro cargado en
                     otra (la del alumno) → la plata queda en una caja y el
                     sistema la cuenta en otra. -->
                <q-banner
                  v-if="sedeCobroFueraDeJornada && jornadaSede"
                  dense
                  rounded
                  class="bg-yellow-1 q-mb-md"
                >
                  <template #avatar>
                    <q-icon name="warning" color="warning" />
                  </template>
                  <div class="text-body2">
                    Estás en jornada en <strong>{{ jornadaSede.branchName }}</strong
                    >, pero este cobro se carga en <strong>{{ resumenSede ?? 'otra sede' }}</strong
                    >. Si la plata queda en {{ jornadaSede.branchName }}, cambiá la sede del cobro.
                  </div>
                  <template v-if="puedeCobrarEnSedeDeJornada" #action>
                    <q-btn
                      flat
                      no-caps
                      color="primary"
                      :label="`Cobrar en ${jornadaSede.branchName}`"
                      @click="usarSedeDeJornada"
                    />
                  </template>
                </q-banner>

                <div class="q-gutter-sm">
                  <q-btn
                    v-for="opt in paymentOptions"
                    :key="opt.value"
                    :label="opt.label"
                    :icon="opt.icon"
                    size="lg"
                    class="full-width"
                    no-caps
                    :color="paymentMethod === opt.value ? 'primary' : undefined"
                    :outline="paymentMethod !== opt.value"
                    :unelevated="paymentMethod === opt.value"
                    @click="paymentMethod = opt.value"
                  />
                </div>

                <!-- Caso Paoloni (2026-12-09): el precio no se veía en ningún lado
                     (solo como valor inicial del monto) y el profe quiso subirlo
                     escribiendo el total en el monto. Ahora el precio se muestra
                     como precio, con su origen. -->
                <q-banner
                  v-if="montoTope !== null"
                  dense
                  rounded
                  class="bg-grey-2 text-dark q-mt-md"
                >
                  <div class="text-weight-bold">
                    {{ montoTopeEtiqueta }}:
                    {{ formatPrice(montoTope, autocompletar?.currency ?? 'ARS') }}
                  </div>
                  <div v-if="montoTopeOrigen" class="text-caption text-grey-8">
                    {{ montoTopeOrigen }}
                  </div>
                </q-banner>

                <q-input
                  v-model.number="amount"
                  type="number"
                  inputmode="numeric"
                  :label="mode === 'misc' ? 'Monto' : 'Monto recibido'"
                  outlined
                  class="q-mt-md"
                  :suffix="montoSymbol"
                  :error="montoExcedeTope"
                  :error-message="montoExcedeMensaje"
                  :hint="
                    mode === 'alta'
                      ? 'Por defecto se cobra el total. Editá si el cobro es parcial.'
                      : mode === 'renew'
                        ? autocompletar?.intent === 'settle'
                          ? 'Lo que recibís ahora. No puede superar la deuda.'
                          : precioAcordado
                            ? 'Si recibís menos que el precio acordado, la diferencia queda como deuda.'
                            : 'Si recibís menos, la diferencia queda como deuda. Para cobrar otro precio usá Precio acordado.'
                        : ''
                  "
                />

                <!-- Precio acordado (feedback 2026-09-07): renovar a un precio distinto
                     del de lista, con motivo, SIN deuda. No es lo mismo que bajar el
                     Monto (eso es un pago parcial y deja deuda por la diferencia). -->
                <template v-if="mode === 'renew'">
                  <!-- Prorrateo hasta fin de mes (2026-09-07, también al renovar):
                       vence el último día del mes y se cobra el proporcional
                       editable. Excluyente con precio acordado. -->
                  <q-toggle
                    v-if="!precioAcordado"
                    v-model="renewProrate"
                    label="Prorratear hasta fin de mes"
                    class="q-mt-sm"
                    @update:model-value="onRenewProrateToggle"
                  />
                  <div v-if="renewProrate" class="row q-col-gutter-sm q-mt-xs items-center">
                    <div class="col-12 col-sm-5">
                      <q-input
                        v-model.number="renewProratedPrice"
                        type="number"
                        inputmode="numeric"
                        label="Precio prorrateado"
                        outlined
                        dense
                        :suffix="montoSymbol"
                        hint="Sugerido según los días restantes. Editable."
                        @update:model-value="onRenewProratedPriceChange"
                      />
                    </div>
                    <div class="col-12 col-sm-7 text-caption text-grey-7">
                      Cobra {{ renewMonthEndParts.daysCharged }} de
                      {{ renewMonthEndParts.daysInMonth }} días · arranca el
                      {{ formatShortDate(renewStartDate) }} · vence el
                      {{ formatShortDate(renewMonthEndParts.endDate) }}
                    </div>
                  </div>
                  <q-toggle
                    v-if="!renewProrate"
                    v-model="precioAcordado"
                    label="Precio acordado (distinto al propuesto)"
                    class="q-mt-sm"
                    @update:model-value="onPrecioAcordadoToggle"
                  />
                  <div v-if="precioAcordado" class="row q-col-gutter-sm q-mt-xs">
                    <div class="col-12 col-sm-5">
                      <q-input
                        v-model.number="precioAcordadoMonto"
                        type="number"
                        inputmode="numeric"
                        label="Precio acordado"
                        outlined
                        dense
                        :suffix="montoSymbol"
                        @update:model-value="onPrecioAcordadoMontoChange"
                      />
                    </div>
                    <div class="col-12 col-sm-7">
                      <q-input
                        v-model="precioAcordadoMotivo"
                        label="Motivo (requerido)"
                        outlined
                        dense
                        maxlength="500"
                        placeholder="Ej.: PROMO, alumno aire libre, staff"
                      />
                    </div>
                  </div>
                  <q-banner
                    v-if="
                      precioAcordado &&
                      autocompletar?.amount != null &&
                      typeof precioAcordadoMonto === 'number'
                    "
                    dense
                    rounded
                    class="bg-blue-1 text-grey-9 q-mt-sm"
                  >
                    Precio propuesto
                    {{ formatPrice(autocompletar.amount, autocompletar.currency ?? 'ARS') }} →
                    acordado
                    {{ formatPrice(precioAcordadoMonto, autocompletar.currency ?? 'ARS') }}. No
                    genera deuda.
                  </q-banner>
                </template>

                <!-- Alta parcial: aviso de deuda remanente -->
                <q-banner
                  v-if="mode === 'alta' && isAltaPartial"
                  dense
                  rounded
                  class="bg-warning text-dark q-mt-sm"
                >
                  <template #avatar>
                    <q-icon name="warning" color="dark" />
                  </template>
                  El alumno quedará deudor por
                  {{ formatPrice(altaPrice - (amount ?? 0), altaCurrency) }}.
                </q-banner>

                <!-- Cuenta banco (COBRO-04) — sólo transferencia/tarjeta/domiciliación. -->
                <template v-if="needsBankAccount">
                  <div v-if="loadingBankAccounts" class="q-mt-md">
                    <q-skeleton type="QInput" />
                  </div>

                  <!-- Hay cuentas de la moneda -->
                  <template v-else-if="bankAccounts.length > 0">
                    <q-select
                      v-model="selectedBankAccountId"
                      :options="bankAccountOptions"
                      emit-value
                      map-options
                      label="Cuenta banco"
                      outlined
                      class="q-mt-md"
                    >
                      <!-- Atajo "+ Nueva cuenta" en el dropdown (admin/owner). -->
                      <template v-if="canCreateBankAccount" #after>
                        <q-btn
                          flat
                          dense
                          round
                          icon="add"
                          color="primary"
                          aria-label="Nueva cuenta"
                          @click="openCuentaDialog"
                        />
                      </template>
                    </q-select>
                    <!-- Botón de texto inline (admin/owner). -->
                    <q-btn
                      v-if="canCreateBankAccount"
                      flat
                      dense
                      no-caps
                      color="primary"
                      icon="add"
                      label="Nueva cuenta"
                      class="q-mt-xs"
                      @click="openCuentaDialog"
                    />
                    <div
                      v-if="selectedBankAccountId == null"
                      class="text-subtitle2 text-weight-regular text-warning q-mt-xs"
                    >
                      Elegí una cuenta bancaria para cobrar por transferencia, tarjeta o
                      domiciliación.
                    </div>
                  </template>

                  <!-- Sin cuentas de la moneda, admin/owner -->
                  <template v-else-if="canCreateBankAccount">
                    <div class="text-body1 text-warning q-mt-md">
                      No hay cuentas de esta moneda. Creá una para continuar.
                    </div>
                    <q-btn
                      unelevated
                      no-caps
                      color="primary"
                      icon="add"
                      label="Crear cuenta"
                      class="q-mt-sm"
                      @click="openCuentaDialog"
                    />
                  </template>

                  <!-- Sin cuentas, profe/recepción: efectivo sigue disponible -->
                  <q-banner v-else dense rounded class="bg-warning text-dark q-mt-md">
                    <template #avatar>
                      <q-icon name="warning" color="dark" />
                    </template>
                    Todavía no hay cuentas bancarias cargadas. Pedile al dueño que cargue una para
                    cobrar por transferencia, tarjeta o domiciliación. Podés cobrar en efectivo.
                  </q-banner>
                </template>

                <!-- Efectivo: la caja destino sigue la SEDE DEL COBRO (CR-CAJA)
                     y se MUESTRA (UAT caja/cobros 2026-07-21: "lo cobré en
                     efectivo, ¿a qué caja lo manda?"). Si esa sede no tiene
                     caja efectivo no se muestra nada acá; el 400 claro lo da
                     el server al confirmar. -->
                <div
                  v-else-if="cajaEfectivo"
                  class="text-subtitle2 text-weight-regular text-grey-7 q-mt-md"
                >
                  <q-icon name="savings" size="xs" class="q-mr-xs" />Entra a
                  <span class="text-weight-medium">{{ cajaEfectivo.name }}</span>
                </div>

                <div class="text-subtitle2 text-weight-regular text-grey-7 q-mt-sm">
                  <q-icon name="schedule" size="xs" class="q-mr-xs" />Queda pendiente de validación.
                </div>
              </template>

              <template v-else-if="currentStep === 4">
                <div class="text-h5 q-mb-md">Resumen</div>
                <CobroResumen
                  :socio="resumenSocio"
                  :sede="resumenSede"
                  :que-secobra="resumenQueSecobra"
                  :como-paga="resumenComoPaga"
                  :total="amount"
                  :currency="resumenCurrency"
                  :debt-warning="resumenDebtWarning"
                />
              </template>
            </div>
          </transition>

          <!-- Desktop: inline-bottom action -->
          <div v-if="$q.screen.gt.sm" class="q-mt-lg">
            <q-btn
              color="primary"
              size="lg"
              no-caps
              :label="primaryActionLabel"
              :loading="submitting"
              :disable="primaryActionDisabled"
              @click="onPrimaryAction"
            />
          </div>
        </div>

        <!-- RIGHT: sticky accumulated summary panel (desktop) -->
        <div v-if="$q.screen.gt.sm" class="cobros-summary-col">
          <div class="cobros-summary-panel bg-summary-surface q-pa-lg">
            <div class="text-subtitle2 text-weight-regular text-grey-7 q-mb-sm">Resumen</div>
            <CobroResumen
              :socio="resumenSocio"
              :sede="resumenSede"
              :que-secobra="resumenQueSecobra"
              :como-paga="resumenComoPaga"
              :total="amount"
              :currency="resumenCurrency"
              :debt-warning="resumenDebtWarning"
            />
          </div>
        </div>
      </div>

      <!-- Mobile: sticky action bar -->
      <q-page-sticky v-if="!$q.screen.gt.sm" position="bottom" :offset="[0, 16]" expand>
        <div class="cobros-sticky-action">
          <q-btn
            color="primary"
            size="lg"
            class="full-width"
            no-caps
            :label="primaryActionLabel"
            :loading="submitting"
            :disable="primaryActionDisabled"
            @click="onPrimaryAction"
          />
        </div>
      </q-page-sticky>

      <div v-if="!$q.screen.gt.sm" style="height: 80px"></div>
    </div>

    <!-- Abandon-flow confirmation -->
    <q-dialog v-model="abandonDialog">
      <q-card>
        <q-card-section class="text-body1">
          Si salís ahora, se pierden los datos cargados.
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps color="primary" label="Seguir cargando" @click="cancelAbandon" />
          <q-btn unelevated no-caps color="negative" label="Salir" @click="confirmAbandon" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Alta rápida de cuenta banco (D-08) — sólo montado si admin/owner. -->
    <CuentaBancariaFormDialog
      v-if="canCreateBankAccount"
      v-model="showCuentaDialog"
      :selected-country="chargeCountry"
      :is-owner="isOwnerUser"
      :default-currency="chargeCurrency"
      @saved="onBankAccountSaved"
    />
  </q-page>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';
import { useQuasar } from 'quasar';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { createLogger } from 'src/utils/logger';
import { extractError, isExpectedClientError } from 'src/utils/extract-error';
import { showTrialBookingChanges, type TrialBookingChange } from 'src/utils/trial-booking-changes';
import { formatPrice } from 'src/utils/format-price';
import { formatDate } from 'src/utils/format-date';
import { JORNADA_ROLES, ZERO_PRICE_LABEL } from 'src/config/templo-config';
import { useStaffAttendanceApi } from 'src/composables/useStaffAttendanceApi';
import { sedeCobroDistintaDeJornada, type JornadaSede } from 'src/utils/sede-cobro-jornada';
import { useMembersApi } from 'src/composables/useMembersApi';
import { usePricingSettingsApi } from 'src/composables/usePricingSettingsApi';
import {
  useFinanceLoadApi,
  type AutocompletarResult,
  type CoachAltaInput,
} from 'src/composables/useFinanceLoadApi';
import { useSubscriptionsApi } from 'src/composables/useSubscriptionsApi';
import { useAuthStore } from 'src/stores/useAuthStore';
import { isBranchScopedRole } from 'src/utils/branch-scope';
import { PAYMENT_METHOD_LABELS, PAYMENT_METHOD_COLORS } from 'src/types/transaction';
import { WELLHUB_COLOR, WELLHUB_LABEL } from 'src/utils/wellhub-label';
import { PLAN_TIER_LABELS, isInvitationPlan, planClassesLabel } from 'src/types/subscription';
import type { PaymentMethod, TransactionListItem } from 'src/types/transaction';
import type { BranchOption, UserStatus } from 'src/types/member';
import type { DuplicateMatch } from 'src/composables/useMembersApi';
import type { PlanListItem, PlanTier } from 'src/types/subscription';
import FixedSchedulePicker from 'src/components/scheduling/FixedSchedulePicker.vue';
import CobroResumen from 'src/components/caja/CobroResumen.vue';
import CuentaBancariaFormDialog from 'src/components/caja/CuentaBancariaFormDialog.vue';
import { dniError, dniRule } from 'src/utils/dni';

const log = createLogger('cobros');
const $q = useQuasar();
const route = useRoute();
const router = useRouter();
const membersApi = useMembersApi();
const financeApi = useFinanceLoadApi();
const subsApi = useSubscriptionsApi();
const pricingApi = usePricingSettingsApi();
const attendanceApi = useStaffAttendanceApi();
const authStore = useAuthStore();

// El "modo" antiguo pasa a ser la ASOCIACIÓN elegida en el paso 2 (D-01, sin
// toggle de modo). Arranca en null: nada preseleccionado hasta el paso 2.
type Mode = 'renew' | 'misc' | 'alta';
type LoadPaymentMethod = 'cash' | 'transfer' | 'card' | 'direct_debit';

interface MemberSearchOption {
  id: number;
  displayLabel: string;
  statusLabel: string;
  statusColor: string;
  /** Nombre del plan vigente, o null si no tiene. Se muestra bajo el nombre
   *  (UAT caja/cobros 2026-07-21: el badge decía sólo "Activa" y el operador no
   *  sabía QUÉ plan estaba por cobrar). El dato ya venía en el payload de
   *  /members/search — sólo faltaba renderizarlo. */
  planLabel: string | null;
  /** 2026-09-26 (feat/admin-sede-visitantes): true cuando la fila es de OTRA
   *  sede que la del admin_sede (picker con `includeOtherBranches`). */
  isOtherBranch: boolean;
  visitorBranchName: string | null;
  /** Fase 204 (D-09): persona Wellhub que todavía no es socia (visitante o
   *  ex-alumno vinculado). No se le cobra desde acá: se la manda a su ficha. */
  isWellhub: boolean;
}

// ─── Wizard step state ──────────────────────────────────────────────────────
// 0 = portada, 1 = Socio, 2 = ¿Qué se cobra?, 3 = ¿Cómo se paga?, 4 = Resumen.
const currentStep = ref(0);
const slideDir = ref<'forward' | 'back'>('forward');
const STEP_LABELS = ['Socio', '¿Qué se cobra?', '¿Cómo se paga?', 'Resumen'];

const transitionName = computed(() =>
  slideDir.value === 'forward' ? 'cobro-slide-forward' : 'cobro-slide-back'
);
// prefers-reduced-motion → plain fade instead of the horizontal slide.
const reducedMotion = ref(
  typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
);

// ─── Form state ───────────────────────────────────────────────────────────
const mode = ref<Mode | null>(null);
const selectedMember = ref<MemberSearchOption | null>(null);
const amount = ref<number | null>(null);
const concepto = ref('');
const paymentMethod = ref<LoadPaymentMethod | null>(null);
// COBRO-01: motivo estructurado del cobro suelto. Se persiste como columna
// misc_reason, no en notes. Default 'sin_plan' SOLO si el socio no tiene plan
// vigente; con plan vigente el default es 'otro' (caso German Blanco
// 2026-09-12: un 'sin_plan' sobre un socio con plan queda huérfano en la
// bandeja — no se valida a mano y ya no hay plan que asignar para imputarlo).
type MiscReason = 'sin_plan' | 'otro';
const miscReason = ref<MiscReason | null>('sin_plan');
const miscReasonOptions: Array<{ label: string; value: MiscReason }> = [
  { label: 'Sin plan activo', value: 'sin_plan' },
  { label: 'Otro', value: 'otro' },
];
function miscReasonLabel(value: MiscReason): string {
  return miscReasonOptions.find((o) => o.value === value)?.label ?? value;
}
/** 'otro' cuando el socio tiene plan vigente (autocompletar.hasRenewable), 'sin_plan' si no. */
function defaultMiscReason(): MiscReason {
  return autocompletar.value?.hasRenewable ? 'otro' : 'sin_plan';
}
/** El operador dejó 'sin_plan' pero el socio SÍ tiene plan vigente → aviso. */
const miscReasonMismatch = computed(
  () =>
    mode.value === 'misc' &&
    miscReason.value === 'sin_plan' &&
    autocompletar.value?.hasRenewable === true
);

// Step-2 associations (D-01, replaces the old mode toggle). Selecting one sets
// `mode` and drives which endpoint the confirm dispatches.
// Las opciones de asociación se declaran junto al estado de `autocompletar`,
// más abajo: el hint de `renew` depende del vencimiento vigente.

// ─── Alta + plan (Mode C) ─────────────────────────────────────────────────
// Sede elegida del socio (default = sede del profe, editable a sus sedes).
const sucursalId = ref<number | null>(authStore.user?.branchId ?? null);
const branchOptions = ref<BranchOption[]>([]);
// Mini-form de alumno nuevo: visible al tocar "+ Nuevo alumno"; se colapsa al
// elegir un socio existente (typeahead o dedup).
const showNewStudentForm = ref(false);
const newStudent = ref<{ firstName: string; lastName: string; dni: string }>({
  firstName: '',
  lastName: '',
  dni: '',
});
// Dedup por DNI on-blur (≥7 dígitos). El server es la autoridad en Confirmar.
const dedupMatch = ref<DuplicateMatch | null>(null);
const dedupChecking = ref(false);

// Plan grid (por sede) + selección + Zero + turnos fijos (solo planes fixed).
const plans = ref<PlanListItem[]>([]);
const loadingPlans = ref(false);
const selectedPlan = ref<PlanListItem | null>(null);
const zeroPrice = ref(false);
// Alta prorrateada hasta fin de mes: usa "hoy" como inicio (el server también),
// vigencia al último día del mes y precio proporcional editable.
const prorateToMonthEnd = ref(false);
const proratedPrice = ref<number | null>(null);
const scheduleIds = ref<number[]>([]);
// IDs de los tickets que ESTA alta creó-nuevo → chip "Nuevo" tras el re-fetch.
const createdNewTicketIds = ref<Set<number>>(new Set());

// ─── Typeahead state ──────────────────────────────────────────────────────
const memberSearchResults = ref<MemberSearchOption[]>([]);
const searchQuery = ref('');
const searchingMembers = ref(false);
// Visitantes de otra sede (feat/admin-sede-visitantes, 2026-09-26): único
// punto de decisión de rol para esta página — ver utils/branch-scope.ts.
const isAdminSede = computed(() => isBranchScopedRole(authStore.user?.role));
// Toggle EXPLÍCITO del picker cross-sede — arranca apagado siempre.
const searchOtherBranches = ref(false);
// ¿El socio elegido es un visitante (otra sede)? Solo puede ser true cuando
// isAdminSede Y el toggle de arriba estaba prendido al buscarlo.
const isVisitorSelected = computed(() => selectedMember.value?.isOtherBranch === true);

// ─── Autocompletar (Mode A) ───────────────────────────────────────────────
const autocompletar = ref<AutocompletarResult | null>(null);
const autocompletando = ref(false);

// Step-2 associations (D-01, replaces the old mode toggle). Selecting one sets
// `mode` and drives which endpoint the confirm dispatches.
//
// El hint de `renew` es dinámico (UAT caja/cobros 2026-07-21): cuando el plan
// sigue vigente, renovar NO pisa el período en curso — la renovación nace
// 'scheduled' y arranca el día del vencimiento. Decirlo explícitamente evita que
// el staff crea que tiene que esperar al vencimiento para cobrar el mes que viene.
//
// `stillCovered` exige vencimiento ESTRICTAMENTE futuro. Con el plan ya vencido
// (o venciendo hoy) la copy vuelve a "Renovar plan vigente", que es lo correcto:
// en ese caso renewSubscription arranca el nuevo período HOY, no a futuro, así
// que anunciar una fecha de inicio sería mentira. Mismo borde que el service
// (`oldSubExpired` / `autoStartDate` en subscriptions/service.ts).
const associationOptions = computed<
  Array<{ value: Mode; label: string; hint: string; icon: string }>
>(() => {
  const endDate = autocompletar.value?.currentEndDate ?? null;
  const stillCovered = endDate !== null && endDate > new Date().toISOString().split('T')[0];
  // Con deuda, esta opción NO renueva nada: liquida el saldo del plan que debe
  // (el API decide settle). Decirlo con todas las letras evita que el staff
  // busque "cargar el pago" por el alta (casos Zabala/Martínez 2026-09-09).
  const outstanding = autocompletar.value?.outstanding ?? 0;
  const renewOption =
    outstanding > 0
      ? {
          value: 'renew' as const,
          label: 'Cobrar deuda del plan',
          hint: `Debe ${formatPrice(outstanding, autocompletar.value?.currency ?? 'ARS')}${
            autocompletar.value?.planName ? ` — Plan ${autocompletar.value.planName}` : ''
          }`,
          icon: 'autorenew',
        }
      : {
          value: 'renew' as const,
          label: stillCovered ? 'Cobrar próximo período' : 'Renovar plan vigente',
          hint: stillCovered
            ? `Arranca el ${formatDate(endDate)}, al vencer el actual`
            : 'Cobrar la renovación del plan activo',
          icon: 'autorenew',
        };
  return [
    renewOption,
    {
      value: 'alta',
      label: 'Asignar plan nuevo',
      hint: 'Elegir un plan del catálogo',
      icon: 'add_card',
    },
    {
      value: 'misc',
      label: 'Cobro suelto',
      hint: 'Un cobro sin plan, con motivo',
      icon: 'receipt',
    },
  ];
});

// ─── Mis cargas ───────────────────────────────────────────────────────────
const myLoads = ref<TransactionListItem[]>([]);
const loadingMyLoads = ref(false);

// ─── Submit / idempotency ─────────────────────────────────────────────────
const submitting = ref(false);
// One key per confirmation ATTEMPT (D-09). Generated lazily on the first tap of
// Confirmar for the current form state, reused across retries of that same
// attempt, and regenerated only after an acknowledged success (form reset).
const currentIdempotencyKey = ref<string | null>(null);

// Domiciliación sólo en España (instrumento SEPA). `chargeCountry` se define más
// abajo pero el computed es lazy — se evalúa recién desde el template. El backend
// valida lo mismo contra branches.country en transaction-service.create(), así que
// esconder la opción es comodidad, no la barrera.
const paymentOptions = computed<Array<{ label: string; value: LoadPaymentMethod; icon: string }>>(
  () => {
    const opts: Array<{ label: string; value: LoadPaymentMethod; icon: string }> = [
      { label: 'Efectivo', value: 'cash', icon: 'payments' },
      { label: 'Transferencia', value: 'transfer', icon: 'swap_horiz' },
      { label: 'Tarjeta', value: 'card', icon: 'credit_card' },
    ];
    if (chargeCountry.value === 'ES') {
      opts.push({ label: 'Domiciliación', value: 'direct_debit', icon: 'account_balance' });
    }
    return opts;
  }
);

const currencySymbol = computed(() => (autocompletar.value?.currency === 'EUR' ? '€' : '$'));
// Monto suffix: alta usa la moneda del plan; renew/misc la del socio.
const montoSymbol = computed(() =>
  mode.value === 'alta' ? altaCurrencySymbol.value : currencySymbol.value
);

// Contexto de alumno nuevo: mini-form abierto sin socio existente adoptado. Un
// alumno nuevo no tiene member id, así que sólo `alta` es válido (WR-01).
const isNewStudentContext = computed(() => showNewStudentForm.value && !selectedMember.value);

// Renovar/Cobro suelto requieren un socio existente. Deshabilitarlos para un
// alumno nuevo evita el callejón sin salida (Confirmar permanentemente
// deshabilitado en misc / paso 2 vacío en renew).
function isAssociationDisabled(value: Mode): boolean {
  if (isNewStudentContext.value && (value === 'renew' || value === 'misc')) return true;
  // 2026-09-26 (feat/admin-sede-visitantes): "asignar plan nuevo" a un
  // visitante NO es "cobrarle" (Franco pidió cobro, no alta/enrolamiento) —
  // opción MÁS RESTRICTIVA a propósito, ver reporte de la fase. Solo cobro
  // (renovar/cobro suelto) para un socio de otra sede.
  if (value === 'alta' && isVisitorSelected.value) return true;
  // Caso Martínez (2026-09-09): la socia ya tenía el plan cargado con deuda y
  // el profe fue por "Asignar plan nuevo" para "cargarle el pago" → 409 "ya
  // tiene una suscripción presencial activa". Con saldo pendiente el alta no
  // es el camino: se deshabilita y se señala "Cobrar deuda del plan". Sin
  // deuda queda habilitada (plan online + presencial, pase especial, etc.).
  return (
    value === 'alta' && !isNewStudentContext.value && (autocompletar.value?.outstanding ?? 0) > 0
  );
}

/** Motivo que se muestra en lugar del hint cuando una asociación está deshabilitada. */
function associationDisabledHint(value: Mode): string {
  if (value === 'alta' && isVisitorSelected.value) {
    return 'Es un alumno de otra sede: solo se le puede cobrar, no asignarle un plan nuevo';
  }
  if (value === 'alta') return 'Ya tiene plan con deuda: cobrala con "Cobrar deuda del plan"';
  return 'Solo para socios existentes';
}

// Selecting a step-2 association: set the mode and (re)load its dependencies.
// Preserves the socio + debt (autocompletar), clears the per-charge fields and
// the idempotency key (deliberate target change → new attempt).
function onSelectAssociation(m: Mode) {
  if (isAssociationDisabled(m)) return;
  if (mode.value === m) return;
  mode.value = m;
  amount.value = null;
  concepto.value = '';
  miscReason.value = defaultMiscReason();
  resetPrecioAcordado();
  selectedPlan.value = null;
  zeroPrice.value = false;
  prorateToMonthEnd.value = false;
  proratedPrice.value = null;
  scheduleIds.value = [];
  currentIdempotencyKey.value = null;
  if (m === 'alta') {
    if (branchOptions.value.length === 0) void loadBranches();
    void loadAltaPlans();
  }
  if (m === 'renew' && autocompletar.value?.hasRenewable && autocompletar.value.amount != null) {
    amount.value = autocompletar.value.amount;
  }
}

// ─── Accumulated summary (shared CobroResumen: desktop panel + step 4) ──────
const resumenSocio = computed<string | null>(() => {
  if (selectedMember.value) return selectedMember.value.displayLabel;
  if (showNewStudentForm.value) {
    const name = `${newStudent.value.firstName} ${newStudent.value.lastName}`.trim();
    return name || null;
  }
  return null;
});
const resumenQueSecobra = computed<string | null>(() => {
  if (mode.value === 'renew') return autocompletar.value?.planName ?? null;
  if (mode.value === 'alta') return selectedPlan.value?.name ?? null;
  if (mode.value === 'misc') {
    return concepto.value.trim() || (miscReason.value ? miscReasonLabel(miscReason.value) : null);
  }
  return null;
});
const resumenComoPaga = computed<string | null>(() => {
  if (!paymentMethod.value) return null;
  return paymentOptions.value.find((o) => o.value === paymentMethod.value)?.label ?? null;
});
const resumenCurrency = computed(() =>
  mode.value === 'alta' ? altaCurrency.value : (autocompletar.value?.currency ?? 'ARS')
);
const resumenDebtWarning = computed<string | null>(() => {
  const out = autocompletar.value?.outstanding ?? 0;
  if (out <= 0) return null;
  return `Debe ${formatPrice(out, autocompletar.value?.currency ?? 'ARS')}`;
});
// Sede del cobro resuelta (nombre). CR-CAJA: aplica a TODOS los modos — el
// operador la elige (alta: paso 2; renovación/suelto: paso 3) con default =
// sede del socio, y es el branchId que se persiste en el cargo.
const resumenSede = computed<string | null>(() => {
  return branchOptions.value.find((b) => b.id === sucursalId.value)?.name ?? null;
});

// ─── Cuenta banco (COBRO-04) ────────────────────────────────────────────────
// Sólo para transferencia/tarjeta/domiciliación: se elige la cuenta banco (type=banco, activa)
// de la MONEDA del cobro. El server (assertChosenBankAccount, Plan 01) es la
// autoridad; acá sólo guiamos y filtramos. Efectivo nunca muestra el selector.
const bankAccounts = ref<Array<{ id: number; name: string; currency: string }>>([]);
const loadingBankAccounts = ref(false);
const selectedBankAccountId = ref<number | null>(null);

const needsBankAccount = computed(
  () =>
    paymentMethod.value === 'transfer' ||
    paymentMethod.value === 'card' ||
    paymentMethod.value === 'direct_debit'
);

const bankAccountOptions = computed(() =>
  bankAccounts.value.map((a) => ({ label: a.name, value: a.id }))
);

// admin/owner ven el atajo "+ Nueva cuenta"; el gate real es ADMIN_ROLES en la
// ruta de creación (150 D-12 / 149 D-04) — acá sólo se oculta el botón.
const canCreateBankAccount = computed(() => {
  const role = authStore.user?.role;
  return role === 'owner' || role === 'admin';
});

async function loadBankAccounts() {
  loadingBankAccounts.value = true;
  try {
    const { accounts } = await financeApi.listBankAccounts(resumenCurrency.value);
    bankAccounts.value = accounts;
  } catch (err: unknown) {
    log.error('Error cargando cuentas bancarias', {
      error: err instanceof Error ? err.message : String(err),
    });
    bankAccounts.value = [];
  } finally {
    loadingBankAccounts.value = false;
  }
}

// ─── Caja destino en efectivo (informativa) ─────────────────────────────────
// CR-CAJA: para cash la caja sigue la SEDE DEL COBRO (el select de Sede,
// default = sede del socio) — el operador necesita ver a dónde va la plata
// (UAT caja/cobros 2026-07-21). null cuando esa sede no tiene caja efectivo:
// se omite el cartel; si confirma igual, el server rechaza con un 400 claro.
const cajaEfectivo = ref<{ id: number; name: string } | null>(null);

async function loadCajaEfectivo() {
  if (sucursalId.value == null) {
    cajaEfectivo.value = null;
    return;
  }
  try {
    const { caja } = await financeApi.getCajaEfectivo(resumenCurrency.value, sucursalId.value);
    cajaEfectivo.value = caja;
  } catch (err: unknown) {
    log.warn('No se pudo resolver la caja de efectivo destino', {
      error: err instanceof Error ? err.message : String(err),
    });
    cajaEfectivo.value = null;
  }
}

// CR-CAJA: cambiar la sede del cobro (renovación/suelto) = otro cobro → nueva
// idempotency key. Liviano a propósito: NO recarga planes del alta.
function onSedeCobroChange() {
  currentIdempotencyKey.value = null;
}

// ─── Aviso: sede del cobro ≠ sede de la jornada abierta ─────────────────────
// Caso Pato 2026-11-07 (ver utils/sede-cobro-jornada.ts): la referencia es la
// jornada abierta de quien cobra, no su sede de alta. Solo roles con jornada
// (JORNADA_ROLES): gestión no ficha y cobra a distancia → sin aviso.
const jornadaSede = ref<JornadaSede | null>(null);

async function loadJornadaSede() {
  const role = authStore.user?.role;
  if (!role || !JORNADA_ROLES.includes(role)) {
    jornadaSede.value = null;
    return;
  }
  try {
    const me = await attendanceApi.getMe();
    jornadaSede.value = me.open
      ? { branchId: me.open.branchId, branchName: me.open.branchName }
      : null;
  } catch (err: unknown) {
    // El aviso es una ayuda: si falla, la PoS sigue igual que antes.
    log.warn('No se pudo leer la jornada abierta', {
      error: err instanceof Error ? err.message : String(err),
    });
    jornadaSede.value = null;
  }
}

// Solo renovación/cobro suelto: el alta elige la sede del ALUMNO en el paso 2
// (define dónde entrena, no solo la caja) — ahí no se sugiere cambiarla.
const sedeCobroFueraDeJornada = computed(
  () =>
    (mode.value === 'renew' || mode.value === 'misc') &&
    sedeCobroDistintaDeJornada(jornadaSede.value, sucursalId.value)
);

const puedeCobrarEnSedeDeJornada = computed(
  () =>
    jornadaSede.value != null &&
    branchOptions.value.some((b) => b.id === jornadaSede.value?.branchId)
);

function usarSedeDeJornada() {
  if (!jornadaSede.value) return;
  sucursalId.value = jornadaSede.value.branchId;
  onSedeCobroChange();
}

// Cargar cuentas al elegir transferencia/tarjeta/domiciliación; la caja al elegir efectivo.
watch(paymentMethod, (m) => {
  if (m === 'transfer' || m === 'card') void loadBankAccounts();
  if (m === 'cash') void loadCajaEfectivo();
});

// CR-CAJA: si cambia la sede del cobro (select del alta o del paso de pago),
// la caja efectivo destino es la de la nueva sede.
watch(sucursalId, () => {
  if (paymentMethod.value === 'cash') void loadCajaEfectivo();
});

// Si cambia la moneda del cobro, la cuenta elegida podría quedar de otra moneda:
// se limpia (no debe filtrarse) y se recargan las cuentas de la nueva moneda.
watch(resumenCurrency, () => {
  selectedBankAccountId.value = null;
  // Cambiar de socio/plan puede mover el cobro de España a Argentina con
  // 'Domiciliación' ya elegida. La opción desaparece del selector pero el valor
  // quedaría pegado y el server lo rechazaría al confirmar — se limpia acá para
  // que el operador vuelva a elegir un método que existe en la sede.
  if (paymentMethod.value === 'direct_debit' && chargeCountry.value !== 'ES') {
    paymentMethod.value = null;
  }
  if (needsBankAccount.value) void loadBankAccounts();
  if (paymentMethod.value === 'cash') void loadCajaEfectivo();
});

// ─── Alta rápida de cuenta banco (D-08) — sólo admin/owner ──────────────────
// Reusa CuentaBancariaFormDialog (fase 150). El gate visual es admin/owner; la
// autoridad real es ADMIN_ROLES en la ruta de creación (149 D-04).
const showCuentaDialog = ref(false);
const isOwnerUser = computed(() => authStore.user?.role === 'owner');
// El backend fuerza recordedBy=self SOLO para coach (D-07); el resto de los
// roles recibe el listado completo → la UI muestra quién cargó cada cobro.
const isCoachUser = computed(() => authStore.user?.role === 'coach');
// El diálogo pide país (AR/ES); mapeamos desde la moneda del cobro.
const chargeCountry = computed<'AR' | 'ES'>(() => (resumenCurrency.value === 'EUR' ? 'ES' : 'AR'));
const chargeCurrency = computed<'ARS' | 'EUR'>(() =>
  resumenCurrency.value === 'EUR' ? 'EUR' : 'ARS'
);

function openCuentaDialog() {
  showCuentaDialog.value = true;
}

// Al crear la cuenta: cerrar, refetch de la moneda del cobro y auto-seleccionar
// la nueva (la que no estaba antes del refetch).
async function onBankAccountSaved() {
  showCuentaDialog.value = false;
  const beforeIds = new Set(bankAccounts.value.map((a) => a.id));
  await loadBankAccounts();
  const created = bankAccounts.value.find((a) => !beforeIds.has(a.id));
  if (created) selectedBankAccountId.value = created.id;
}

// Payment buttons only render once the per-mode required fields are present, so
// the coach picks a method right before confirming.
const showPaymentMethods = computed(() => {
  if (mode.value === 'renew') {
    return !autocompletando.value && autocompletar.value?.hasRenewable === true;
  }
  if (mode.value === 'alta') {
    return selectedPlan.value != null;
  }
  return true;
});

const canConfirm = computed(() => {
  if (!paymentMethod.value) return false;
  if (!amount.value || amount.value <= 0) return false;
  // Transferencia/tarjeta requieren cuenta banco (el server igual la valida).
  if (needsBankAccount.value && selectedBankAccountId.value == null) return false;

  if (mode.value === 'alta') {
    const hasAlumno = selectedMember.value != null || newStudentValid.value;
    if (!hasAlumno || sucursalId.value == null || !selectedPlan.value) return false;
    if (selectedPlan.value.bookingMode === 'fixed') {
      return scheduleIds.value.length === (selectedPlan.value.classesPerWeek ?? 0);
    }
    return true;
  }

  if (!selectedMember.value) return false;
  if (mode.value === 'renew') {
    return (
      autocompletar.value?.hasRenewable === true &&
      precioAcordadoValido.value &&
      renewProrateValido.value &&
      !montoExcedeTope.value
    );
  }
  if (mode.value === 'misc') {
    return concepto.value.trim().length > 0 && miscReason.value != null;
  }
  return false;
});

const confirmarLabel = computed(() => {
  if (amount.value && amount.value > 0) {
    const cur =
      mode.value === 'alta' ? altaCurrency.value : (autocompletar.value?.currency ?? 'ARS');
    return `Confirmar · ${formatPrice(amount.value, cur)}`;
  }
  return 'Confirmar';
});

// ─── Per-step gating + primary action ──────────────────────────────────────
const canContinueStep = computed(() => {
  switch (currentStep.value) {
    case 1:
      return selectedMember.value != null || newStudentValid.value;
    case 2:
      if (mode.value === 'renew') return autocompletar.value?.hasRenewable === true;
      if (mode.value === 'alta') {
        if (!selectedPlan.value) return false;
        if (selectedPlan.value.bookingMode === 'fixed') {
          return scheduleIds.value.length === (selectedPlan.value.classesPerWeek ?? 0);
        }
        return true;
      }
      if (mode.value === 'misc') {
        return (
          selectedMember.value != null &&
          concepto.value.trim().length > 0 &&
          miscReason.value != null
        );
      }
      return false;
    case 3:
      if (paymentMethod.value == null || !amount.value || amount.value <= 0) return false;
      if (needsBankAccount.value && selectedBankAccountId.value == null) return false;
      // El monto recibido supera el precio (o la deuda): el error está a la vista
      // en este paso, no se deja llegar al 4 con Confirmar apagado sin explicación.
      if (montoExcedeTope.value) return false;
      return true;
    default:
      return false;
  }
});

const primaryActionLabel = computed(() =>
  currentStep.value >= 4 ? confirmarLabel.value : 'Continuar'
);
const primaryActionDisabled = computed(() =>
  currentStep.value >= 4 ? !canConfirm.value || submitting.value : !canContinueStep.value
);
function onPrimaryAction() {
  if (currentStep.value >= 4) {
    void onConfirm();
  } else {
    goNext();
  }
}

// ─── Wizard navigation + abandon guard ──────────────────────────────────────
const formHasData = computed(
  () =>
    selectedMember.value != null ||
    showNewStudentForm.value ||
    !!amount.value ||
    concepto.value.trim().length > 0 ||
    selectedPlan.value != null ||
    paymentMethod.value != null ||
    mode.value != null
);

const abandonDialog = ref(false);
let onAbandonConfirm: (() => void) | null = null;
let onAbandonCancel: (() => void) | null = null;

function openAbandon(confirmFn: () => void, cancelFn: () => void) {
  onAbandonConfirm = confirmFn;
  onAbandonCancel = cancelFn;
  abandonDialog.value = true;
}
function confirmAbandon() {
  abandonDialog.value = false;
  const fn = onAbandonConfirm;
  onAbandonConfirm = null;
  onAbandonCancel = null;
  fn?.();
}
function cancelAbandon() {
  abandonDialog.value = false;
  const fn = onAbandonCancel;
  onAbandonConfirm = null;
  onAbandonCancel = null;
  fn?.();
}

function startCobro() {
  slideDir.value = 'forward';
  currentStep.value = 1;
  // Se relee en cada cobro: la jornada puede haberse abierto/cerrado/cambiado
  // de sede desde que se abrió la página.
  void loadJornadaSede();
}
function goNext() {
  if (currentStep.value >= 4) return;
  slideDir.value = 'forward';
  currentStep.value += 1;
}
function goBack() {
  if (currentStep.value <= 1) {
    if (formHasData.value) {
      openAbandon(
        () => resetToPortada(),
        () => {}
      );
    } else {
      resetToPortada();
    }
    return;
  }
  slideDir.value = 'back';
  currentStep.value -= 1;
}
function resetToPortada() {
  resetForm();
  mode.value = null;
  slideDir.value = 'back';
  currentStep.value = 0;
}

// Guard browser/route navigation away from a wizard mid-flow with data.
onBeforeRouteLeave((_to, _from, next) => {
  if (currentStep.value >= 1 && formHasData.value) {
    openAbandon(
      () => next(),
      () => next(false)
    );
  } else {
    next();
  }
});

// ─── Progress-header helpers ────────────────────────────────────────────────
function stepLabelClass(n: number): string {
  if (currentStep.value === n) return 'text-primary';
  if (currentStep.value > n) return 'text-grey-8';
  return 'text-grey-6';
}

// ─── Alta helpers ─────────────────────────────────────────────────────────
const dedupMatchName = computed(() => {
  const m = dedupMatch.value;
  if (!m) return '';
  return `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim() || `#${m.id}`;
});

async function loadBranches() {
  try {
    branchOptions.value = await membersApi.getBranches();
    if (sucursalId.value == null || !branchOptions.value.some((b) => b.id === sucursalId.value)) {
      sucursalId.value = branchOptions.value[0]?.id ?? sucursalId.value;
    }
  } catch (err: unknown) {
    log.error('Error cargando sucursales', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

function resetAltaFields() {
  showNewStudentForm.value = false;
  newStudent.value = { firstName: '', lastName: '', dni: '' };
  dedupMatch.value = null;
  dedupChecking.value = false;
  selectedPlan.value = null;
  zeroPrice.value = false;
  scheduleIds.value = [];
}

function onNuevoAlumno() {
  selectedMember.value = null;
  resetChargeFields();
  showNewStudentForm.value = true;
  dedupMatch.value = null;
}

async function onDniBlur() {
  const dni = newStudent.value.dni.trim();
  dedupMatch.value = null;
  if (dni.length < 7) return;
  dedupChecking.value = true;
  try {
    const { matches } = await membersApi.checkDuplicates({ dni });
    const dniMatch = matches.find((m) => m.matchedField === 'dni' && !m.deletedAt);
    dedupMatch.value = dniMatch ?? null;
  } catch (err: unknown) {
    log.error('Error verificando DNI', {
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    dedupChecking.value = false;
  }
}

function onUsarExistente() {
  const m = dedupMatch.value;
  if (!m) return;
  // Fase 204 (D-09): un visitante Wellhub (estado `wellhub`) que coincide por
  // DNI tampoco se cobra desde acá: se lo manda a su ficha para asociarlo.
  if (m.status === 'wellhub') {
    redirectWellhubToFicha({ id: m.id, displayLabel: dedupMatchName.value });
    return;
  }
  selectedMember.value = {
    id: m.id,
    displayLabel: dedupMatchName.value,
    statusLabel: m.status ?? 'Sin plan',
    statusColor: 'grey',
    // El match de dedup no trae el plan; el banner del paso 1 lo resuelve vía
    // autocompletar, que se dispara justo abajo.
    planLabel: null,
    // El dedup de "Nuevo alumno" no pasa por el picker cross-sede — nunca es
    // un visitante (feat/admin-sede-visitantes).
    isOtherBranch: false,
    visitorBranchName: null,
    isWellhub: false,
  };
  resetAltaFields();
  // WR-02: adoptar un socio existente vía dedup debe cargar su autocompletar
  // (deuda POS-01, pre-fill de renovación, moneda del cobro) igual que el
  // typeahead (onMemberSelected).
  void loadAutocompletar(m.id);
}

function onSucursalChange() {
  selectedPlan.value = null;
  scheduleIds.value = [];
  currentIdempotencyKey.value = null;
  void loadAltaPlans();
}

// ─── Alta: plan grid + precio + turnos ────────────────────────────────────
const hasAlumnoContext = computed(
  () => selectedMember.value != null || (mode.value === 'alta' && showNewStudentForm.value)
);

const newStudentValid = computed(
  () =>
    showNewStudentForm.value &&
    newStudent.value.firstName.trim().length > 0 &&
    newStudent.value.lastName.trim().length > 0 &&
    newStudent.value.dni.trim().length >= 7 &&
    dniError(newStudent.value.dni) === null
);

interface TierGroup {
  tier: PlanTier;
  plans: PlanListItem[];
}

// UAT caja/cobros 2026-07-21: el catálogo del país entero (presencial + online +
// especial) se renderizaba en una sola grilla, y llegar al picker de turnos que
// va abajo obligaba a scrollear toda la lista. El filtro colapsa la grilla al
// grupo que el operador está cobrando. 'presencial' arranca preseleccionado
// porque es el caso dominante en el mostrador; las pestañas sin planes no se
// muestran, así que una sede sólo-presencial no ve ruido.
// Fase 177 (D-01): 'paquete' es un grupo propio (NO cae en 'presencial' ni en
// el fallback 'online') porque su tab (Task 2) reemplaza la grilla cruda por
// 2 selectores — las 18 filas por sede nunca deben listarse una por una acá.
type PlanGroupFilter = 'presencial' | 'online' | 'especial' | 'paquete';

function planGroupOf(p: PlanListItem): PlanGroupFilter {
  if (p.planCategory === 'paquete') return 'paquete';
  if (p.planCategory === 'presencial') return 'presencial';
  if (p.planCategory === 'especial') return 'especial';
  return 'online';
}

const PLAN_GROUP_LABELS: Record<PlanGroupFilter, string> = {
  presencial: 'Presencial',
  online: 'Online',
  especial: 'Especiales',
  paquete: 'Paquete de clases',
};

const planGroupFilter = ref<PlanGroupFilter>('presencial');

// Gap-fix 177 (WR-02): la sede del COBRO (sucursalId, CR-CAJA — puede diferir
// de la sede del socio, el operador la edita en el select). `getPlans` no
// filtra presencial/paquete por virtualidad (solo por país) — el gate vive
// acá, mismo criterio que `showPaqueteToggle` en AssignPlanDialog
// (!memberBranchIsVirtual). Nota: `presencial` NO tiene este mismo gate en
// este archivo (gap pre-existente, fuera del alcance de este cierre — el
// backend igual rechaza el alta, ver Tarea 1a).
const sucursalIsVirtual = computed(
  () => branchOptions.value.find((b) => b.id === sucursalId.value)?.isVirtual === true
);

/** Grupos con al menos un plan, en orden fijo. Vacío mientras cargan. */
const planGroupTabs = computed<Array<{ value: PlanGroupFilter; label: string }>>(() => {
  const order: PlanGroupFilter[] = ['presencial', 'online', 'especial', 'paquete'];
  return order
    .filter((g) => plans.value.some((p) => planGroupOf(p) === g))
    .filter((g) => g !== 'paquete' || !sucursalIsVirtual.value)
    .map((g) => ({ value: g, label: PLAN_GROUP_LABELS[g] }));
});

// Si el grupo activo se queda sin planes (cambio de sede/país), caer al primero
// disponible para no mostrar una grilla vacía con planes cargados.
watch(planGroupTabs, (tabs) => {
  if (tabs.length > 0 && !tabs.some((t) => t.value === planGroupFilter.value)) {
    planGroupFilter.value = tabs[0].value;
  }
});

const plansByTier = computed((): TierGroup[] => {
  const tierOrder: PlanTier[] = ['flex', 'foundation', 'performance', 'other'];
  const groups: TierGroup[] = [];
  const visible = plans.value.filter((p) => planGroupOf(p) === planGroupFilter.value);
  for (const tier of tierOrder) {
    const tierPlans = visible.filter((p) => p.planTier === tier);
    if (tierPlans.length > 0) groups.push({ tier, plans: tierPlans });
  }
  return groups;
});

const multiBranchOptions = computed(() =>
  branchOptions.value.filter((b) => !b.isVirtual).map((b) => ({ id: b.id, name: b.name }))
);

const altaCurrency = computed(() => selectedPlan.value?.currency ?? 'ARS');
const altaCurrencySymbol = computed(() => (altaCurrency.value === 'EUR' ? '€' : '$'));

// ALUM-03 / D-04: la regla de recargo por tarjeta. Default conservador OFF: si
// no se pudo confirmar que está activa, NO aplicamos el precio de tarjeta (para
// no cobrar de más). La defensa real es server-side (plan 02); acá la UI se
// mantiene consistente con el server. Se inicializa en onMounted.
const cardSurchargeEnabled = ref(false);

// D-05: regla de Precio Zero. Default conservador OFF: con la regla apagada se
// esconde el toggle Zero (el server ya normaliza zero→regular — 156-01). Con el
// toggle oculto, `zeroPrice` queda en false y el payload viaja `zero:false`.
const zeroPriceEnabled = ref(false);

function getBasePriceFor(plan: PlanListItem, method: LoadPaymentMethod, zero: boolean): number {
  if (method === 'card' && cardSurchargeEnabled.value) {
    return plan.priceCreditCard ?? plan.priceRegular;
  }
  return zero ? plan.priceZero : plan.priceRegular;
}

const altaPrice = computed(() => {
  if (!selectedPlan.value || !paymentMethod.value) return 0;
  // Alta prorrateada: cobramos el proporcional editable, no el precio completo.
  if (prorateToMonthEnd.value) return proratedPrice.value ?? 0;
  return getBasePriceFor(selectedPlan.value, paymentMethod.value, zeroPrice.value);
});

// Precio del mes completo del alta (base para el proporcional): sigue el medio
// de pago (card → priceCreditCard) pero ignora Zero (excluyente con prorrateo).
const altaFullMonthPrice = computed(() => {
  if (!selectedPlan.value || !paymentMethod.value) return 0;
  return getBasePriceFor(selectedPlan.value, paymentMethod.value, false);
});

// Desglose de días del mes en curso ("hoy" = inicio, igual que el server).
const prorationDays = computed(() => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-based
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysCharged = daysInMonth - now.getDate() + 1;
  return { daysInMonth, daysCharged };
});

// Sugerido = round(precio mes completo × días restantes / días del mes).
function suggestProratedPrice(): number {
  const { daysInMonth, daysCharged } = prorationDays.value;
  if (daysInMonth === 0) return altaFullMonthPrice.value;
  return Math.round((altaFullMonthPrice.value * daysCharged) / daysInMonth);
}

function onProrateToggleAlta(): void {
  if (prorateToMonthEnd.value) {
    zeroPrice.value = false;
    proratedPrice.value = suggestProratedPrice();
  } else {
    proratedPrice.value = null;
  }
}

const isAltaPartial = computed(
  () => altaPrice.value > 0 && amount.value != null && amount.value < altaPrice.value
);

function tierLabel(tier: PlanTier): string {
  return PLAN_TIER_LABELS[tier] ?? tier;
}

function tierColor(tier: PlanTier): string {
  const colors: Record<PlanTier, string> = {
    flex: 'blue',
    foundation: 'teal',
    performance: 'deep-purple',
    other: 'grey',
  };
  return colors[tier] ?? 'grey';
}

function selectPlan(plan: PlanListItem) {
  selectedPlan.value = plan;
  scheduleIds.value = [];
  // WR-04: cambiar de plan es un nuevo target → nueva idempotency key, para que
  // un reintento tras un éxito perdido no sea no-op contra el plan anterior.
  currentIdempotencyKey.value = null;
}

// Fase 177 (D-01/D-02): el tab 'paquete' reemplaza la grilla cruda de 18
// filas por 2 selectores (semanas 1-3, clases/semana 1-6). `getPlans` ya
// filtra por branchId → `plans.value` sólo trae las filas del país de la
// sede, así que no hace falta filtrar por país acá (robustez adicional
// innecesaria — las 18 filas del país correcto son las únicas candidatas).
const paqueteSemanas = ref(1);
const paqueteFrecuencia = ref(1);

const PAQUETE_SEMANAS_OPTIONS = [1, 2, 3].map((n) => ({ label: `${n} sem`, value: n }));
const PAQUETE_FRECUENCIA_OPTIONS = [1, 2, 3, 4, 5, 6].map((n) => ({
  label: `${n}/sem`,
  value: n,
}));

const resolvedPaquetePlan = computed<PlanListItem | null>(() => {
  const durationDays = paqueteSemanas.value * 7;
  return (
    plans.value.find(
      (p) =>
        p.planCategory === 'paquete' &&
        p.durationDays === durationDays &&
        p.classesPerWeek === paqueteFrecuencia.value
    ) ?? null
  );
});

const paqueteTotalClases = computed(() => paqueteSemanas.value * paqueteFrecuencia.value);

// Gap-fix 177 (WR-01): entrar al tab paquete (click en el tab) ya NO pisa
// en silencio una selección de OTRA categoría — sólo autoselecciona el
// default (1 sem × 1/sem) si no había nada elegido antes, o si lo elegido
// ya era un paquete. Antes este watch reaccionaba a `planGroupFilter` como
// dependencia directa junto con `resolvedPaquetePlan`, así que el simple
// hecho de clickear el tab "para mirar el precio" reseteaba scheduleIds/
// idempotencyKey y reemplazaba sin aviso una tile ya elegida en otro tab.
watch(planGroupFilter, (group) => {
  if (group !== 'paquete') return;
  if (selectedPlan.value && selectedPlan.value.planCategory !== 'paquete') return;
  if (resolvedPaquetePlan.value) selectPlan(resolvedPaquetePlan.value);
});

// El precio NUNCA se calcula acá — sale de `resolvedPaquetePlan.priceRegular`
// (la matriz de la migración 0205 ya trae el precio). Cambiar cualquier
// selector mientras el tab paquete está activo es una acción explícita del
// admin — SIEMPRE empuja el plan resuelto por el mismo camino que un click
// en la grilla normal (`selectPlan`), así que el resto del flujo de alta
// (monto autocalculado vía `altaPrice`, submit con `planId`) funciona sin
// tocarlo. Si no hay fila para la combinación (no debería pasar con las 18),
// `resolvedPaquetePlan` da null → `selectedPlan` se limpia y el submit queda
// deshabilitado por el mismo guard que hoy exige `selectedPlan` (línea
// ~1148/1182), con el aviso mostrado en el template.
watch(resolvedPaquetePlan, (plan) => {
  if (planGroupFilter.value !== 'paquete') return;
  if (plan) {
    selectPlan(plan);
  } else {
    selectedPlan.value = null;
    scheduleIds.value = [];
    currentIdempotencyKey.value = null;
  }
});

async function loadAltaPlans() {
  if (sucursalId.value == null) {
    plans.value = [];
    return;
  }
  loadingPlans.value = true;
  try {
    const loaded = await subsApi.getPlans(true, { branchId: sucursalId.value });
    // Fase 194: el plan Invitación (paquete + is_trial) solo se asigna activando una
    // invitación: no se ofrece en el alta de Cobros.
    plans.value = loaded.filter((p) => !isInvitationPlan(p));
  } catch (err: unknown) {
    log.error('Error cargando planes', {
      error: err instanceof Error ? err.message : String(err),
    });
    plans.value = [];
  } finally {
    loadingPlans.value = false;
  }
}

// Monto autocalculado: plan × medio de pago × Zero. Editable después a mano.
// `cardSurchargeEnabled` es dependencia (WR-03): arranca en false y se resuelve
// async en onMounted; sin ella, si la regla llega DESPUÉS de elegir plan+tarjeta
// el monto queda con precio regular y no se recalcula → cobro parcial / deuda
// fantasma por el recargo.
watch(
  [selectedPlan, paymentMethod, zeroPrice, cardSurchargeEnabled, prorateToMonthEnd, proratedPrice],
  (newVals, oldVals) => {
    if (mode.value !== 'alta') return;
    // Prorrateo activo: recomputar el sugerido cuando cambia plan o medio de pago
    // (no cuando el profe edita el precio a mano). Índices: 0=plan, 1=method.
    if (prorateToMonthEnd.value && (newVals[0] !== oldVals[0] || newVals[1] !== oldVals[1])) {
      proratedPrice.value = suggestProratedPrice();
    }
    if (selectedPlan.value && paymentMethod.value) {
      amount.value = altaPrice.value;
    }
  }
);

// ─── Typeahead ────────────────────────────────────────────────────────────
// Mapea un socio (resultado de búsqueda o perfil por id) al shape del selector.
// Compartido por el typeahead y el prefill del deep-link `?memberId=` (ALUM-02).
function buildMemberOption(m: {
  id: number;
  firstName: string | null;
  lastName: string | null;
  dni: string | null;
  planName: string | null;
  status: UserStatus | null;
  isOtherBranch?: boolean;
  visitorBranchName?: string | null;
  showWellhubLabel?: boolean;
}): MemberSearchOption {
  let statusLabel = 'Sin plan';
  let statusColor = 'grey';
  if (m.planName) {
    if (m.status === 'activo') {
      statusLabel = 'Activa';
      statusColor = 'positive';
    } else {
      statusLabel = 'Inactiva';
      statusColor = 'negative';
    }
  }
  return {
    id: m.id,
    displayLabel:
      `${m.firstName ?? ''} ${m.lastName ?? ''}${m.dni ? ` (${m.dni})` : ''}`.trim() || `#${m.id}`,
    statusLabel,
    statusColor,
    planLabel: m.planName,
    isOtherBranch: m.isOtherBranch === true,
    visitorBranchName: m.visitorBranchName ?? null,
    isWellhub: m.showWellhubLabel === true,
  };
}

// Fase 204 (D-09): a una persona Wellhub no se le cobra un plan desde Cobros
// sin pasar por la conversión de su ficha (`?asociar=1` abre el CTA). Se
// limpia siempre la selección para que ningún modo de cobro pueda seguir.
function redirectWellhubToFicha(option: Pick<MemberSearchOption, 'id' | 'displayLabel'>): void {
  selectedMember.value = null;
  $q.dialog({
    title: 'Viene por Wellhub',
    message: `${option.displayLabel} usa Wellhub. Para cobrarle un plan, asocialo al templo desde su ficha.`,
    cancel: { flat: true, label: 'Cancelar' },
    ok: { color: 'primary', label: 'Ir a la ficha' },
    persistent: true,
  }).onOk(() => {
    void router.push({ path: `/alumnos/${option.id}`, query: { asociar: '1' } });
  });
}

function onMemberSearch(val: string, update: (fn: () => void) => void, _abort: () => void) {
  searchQuery.value = val;
  const crossBranch = isAdminSede.value && searchOtherBranches.value;
  // Mismo piso que el server (meetsVisitorSearchThreshold): evita un 400
  // apenas el admin_sede tipeó 1-2 letras con el toggle prendido.
  const minLength = crossBranch ? 3 : 2;
  if (!val || val.length < minLength) {
    update(() => {
      memberSearchResults.value = [];
    });
    return;
  }
  searchingMembers.value = true;
  membersApi
    .searchMembers(val, 15, { includeOtherBranches: crossBranch })
    .then((members) => {
      update(() => {
        memberSearchResults.value = members.map((m) => buildMemberOption(m));
      });
    })
    .catch((err: unknown) => {
      log.error('Error buscando socios', {
        error: err instanceof Error ? err.message : String(err),
      });
      update(() => {
        memberSearchResults.value = [];
      });
    })
    .finally(() => {
      searchingMembers.value = false;
    });
}

// ─── Precio acordado (renovación, feedback 2026-09-07) ────────────────────
// Renovar a un precio distinto del de lista con motivo → el server lo guarda
// como priceOverrideAmount/Reason y NO genera deuda. El Monto (amountReceived)
// sigue siendo lo recibido: si es menor al acordado, la diferencia es deuda.
const precioAcordado = ref(false);
const precioAcordadoMonto = ref<number | null>(null);
const precioAcordadoMotivo = ref('');

const precioAcordadoValido = computed(() => {
  if (!precioAcordado.value) return true;
  if (typeof precioAcordadoMonto.value !== 'number' || precioAcordadoMonto.value < 0) return false;
  if (precioAcordadoMotivo.value.trim().length === 0) return false;
  // El server exige amountReceived <= precio: lo cortamos acá con un mensaje claro.
  return (amount.value ?? 0) <= precioAcordadoMonto.value;
});

function onPrecioAcordadoToggle(on: boolean) {
  if (on) {
    precioAcordadoMonto.value = amount.value ?? autocompletar.value?.amount ?? null;
  } else {
    precioAcordadoMonto.value = null;
    precioAcordadoMotivo.value = '';
    if (autocompletar.value?.amount != null) amount.value = autocompletar.value.amount;
  }
}

// El monto recibido sigue al precio acordado (el caso común: se cobra lo acordado).
function onPrecioAcordadoMontoChange(v: number | string | null) {
  if (typeof v === 'number') amount.value = v;
}

function resetPrecioAcordado() {
  precioAcordado.value = false;
  precioAcordadoMonto.value = null;
  precioAcordadoMotivo.value = '';
  renewProrate.value = false;
  renewProratedPrice.value = null;
}

// ─── Prorrateo hasta fin de mes (renovación, 2026-09-07) ──────────────────
// Mismo criterio que la ficha (MemberSubscriptionTab): la renovación arranca
// al vencimiento actual si es futuro, si no hoy; vence el último día de ESE
// mes; sugerido = round(mes completo × días cobrados / días del mes). El
// server recalcula y capea (no puede superar el mes completo).
const renewProrate = ref(false);
const renewProratedPrice = ref<number | null>(null);

const renewStartDate = computed(() => {
  const today = new Date().toISOString().slice(0, 10);
  const end = autocompletar.value?.currentEndDate?.slice(0, 10);
  return end && end >= today ? end : today;
});

const renewMonthEndParts = computed(() => {
  const [y, m, d] = renewStartDate.value.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const daysCharged = daysInMonth - d + 1;
  const endDate = `${y}-${String(m).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
  return { endDate, daysCharged, daysInMonth };
});

const renewFullMonthPrice = computed(() => autocompletar.value?.amount ?? 0);

const renewSuggestedProrated = computed(() => {
  const { daysCharged, daysInMonth } = renewMonthEndParts.value;
  if (daysInMonth === 0) return renewFullMonthPrice.value;
  return Math.round((renewFullMonthPrice.value * daysCharged) / daysInMonth);
});

const renewProrateValido = computed(() => {
  if (!renewProrate.value) return true;
  if (typeof renewProratedPrice.value !== 'number' || renewProratedPrice.value < 0) return false;
  if (renewProratedPrice.value > renewFullMonthPrice.value) return false;
  return (amount.value ?? 0) <= renewProratedPrice.value;
});

// ─── Precio a cobrar y tope del monto recibido (caso Paoloni, 2026-12-09) ────
// En "Pago de plan" el monto recibido nunca puede superar lo que se cobra: la
// deuda (si hay), el precio acordado, el prorrateado o el precio de la
// renovación. El server lo rechaza igual; acá se muestra el precio como precio
// y se avisa en pantalla antes de enviar. null = no aplica (alta / cobro suelto
// / todavía sin datos).
const montoTope = computed<number | null>(() => {
  if (mode.value !== 'renew' || !autocompletar.value?.hasRenewable) return null;
  if (autocompletar.value.intent === 'settle') return autocompletar.value.outstanding;
  if (precioAcordado.value) return precioAcordadoMonto.value;
  if (renewProrate.value) return renewProratedPrice.value;
  return autocompletar.value.amount;
});

const montoTopeEtiqueta = computed(() => {
  if (autocompletar.value?.intent === 'settle') return 'Deuda a cobrar';
  if (precioAcordado.value) return 'Precio acordado';
  if (renewProrate.value) return 'Precio prorrateado';
  return 'Precio a cobrar';
});

// De dónde sale el precio de la renovación. Solo cuando es el que propone el
// sistema: con precio acordado o prorrateo el operador ya lo eligió.
const montoTopeOrigen = computed(() => {
  const a = autocompletar.value;
  if (!a || a.intent !== 'renew' || precioAcordado.value || renewProrate.value) return '';
  switch (a.amountSource) {
    case 'plan_change':
      return 'El plan actual se cargó como cambio de plan: se renueva al precio del plan.';
    case 'previous_period':
      return 'El período actual fue prorrateado: se renueva a lo que pagaba antes, por el mes completo.';
    case 'plan_price':
      return 'El período actual fue prorrateado: se renueva al precio del plan.';
    case 'inherited':
      return 'Es lo que pagó por el período anterior.';
    default:
      return '';
  }
});

const montoExcedeTope = computed(
  () => montoTope.value !== null && (amount.value ?? 0) > montoTope.value
);

const montoExcedeMensaje = computed(() => {
  if (!montoExcedeTope.value || montoTope.value === null) return '';
  const tope = formatPrice(montoTope.value, autocompletar.value?.currency ?? 'ARS');
  if (autocompletar.value?.intent === 'settle') return `No puede superar la deuda (${tope}).`;
  if (precioAcordado.value) return `No puede superar el precio acordado (${tope}).`;
  if (renewProrate.value) return `No puede superar el precio prorrateado (${tope}).`;
  return `No puede superar el precio a cobrar (${tope}). Para cobrar otro precio usá Precio acordado.`;
});

function onRenewProrateToggle(on: boolean) {
  if (on) {
    precioAcordado.value = false;
    precioAcordadoMonto.value = null;
    precioAcordadoMotivo.value = '';
    renewProratedPrice.value = renewSuggestedProrated.value;
    amount.value = renewSuggestedProrated.value;
  } else {
    renewProratedPrice.value = null;
    if (autocompletar.value?.amount != null) amount.value = autocompletar.value.amount;
  }
}

function onRenewProratedPriceChange(v: number | string | null) {
  if (typeof v === 'number') amount.value = v;
}

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

// ─── Selection / mode ─────────────────────────────────────────────────────
function resetChargeFields() {
  amount.value = null;
  concepto.value = '';
  miscReason.value = 'sin_plan';
  autocompletar.value = null;
  resetPrecioAcordado();
  // A deliberate change of target = a new charge → new idempotency key.
  currentIdempotencyKey.value = null;
}

async function onMemberSelected() {
  resetChargeFields();
  resetAltaFields();
  if (!selectedMember.value) return;
  if (selectedMember.value.isWellhub) {
    redirectWellhubToFicha(selectedMember.value);
    return;
  }
  await loadAutocompletar(selectedMember.value.id);
}

async function loadAutocompletar(userId: number) {
  autocompletando.value = true;
  try {
    const res = await financeApi.getAutocompletar(userId);
    autocompletar.value = res;
    // CR-CAJA: default de la sede del cobro = la sede del SOCIO. El operador
    // puede cambiarla en el select de Sede (alta: paso 2; renovación/suelto:
    // paso 3). Mueve la recaudación (branch_id) Y la caja de efectivo.
    //
    // 2026-09-26 (feat/admin-sede-visitantes): para un VISITANTE (socio de
    // otra sede) `res.memberBranchId` NO está en `branchOptions` (acotado a
    // las sedes del admin_sede) — el server rechazaría ese branchId igual
    // (`requireBranchAccess`), pero además el requisito de Franco es que la
    // transacción NUNCA quede en la sede de origen del alumno. Si el default
    // no es seleccionable, cae a la primera sede del operador en vez de a la
    // del socio.
    sucursalId.value = branchOptions.value.some((b) => b.id === res.memberBranchId)
      ? res.memberBranchId
      : (branchOptions.value[0]?.id ?? sucursalId.value);
    if (mode.value === 'renew' && res.hasRenewable && res.amount != null) {
      amount.value = res.amount;
    }
    // El motivo del cobro suelto depende de si el socio tiene plan vigente;
    // recién acá se conoce (resetChargeFields corre antes con autocompletar=null).
    miscReason.value = defaultMiscReason();
  } catch (err: unknown) {
    log.error('Error en autocompletar', {
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({ type: 'negative', message: 'No se pudo cargar el plan del socio.' });
  } finally {
    autocompletando.value = false;
  }
}

// ─── Confirmar (idempotent submit) ────────────────────────────────────────
async function onConfirm() {
  if (!mode.value) return;
  if (!canConfirm.value || !paymentMethod.value || !amount.value) {
    return;
  }
  if (mode.value !== 'alta' && !selectedMember.value) {
    return;
  }
  if (mode.value === 'misc' && miscReason.value == null) {
    return;
  }
  // Generate the idempotency key once per attempt; reuse on retry.
  if (!currentIdempotencyKey.value) {
    currentIdempotencyKey.value = crypto.randomUUID();
  }
  const idempotencyKey = currentIdempotencyKey.value;

  // COBRO-04: sólo transferencia/tarjeta/domiciliación llevan cuenta banco; efectivo nunca.
  const chosenBankAccountId =
    needsBankAccount.value && selectedBankAccountId.value != null
      ? selectedBankAccountId.value
      : undefined;

  submitting.value = true;
  // Alta: SP pendientes del alumno que se resolvieron al cargarle el plan.
  let trialBookings: TrialBookingChange[] | undefined;
  try {
    if (mode.value === 'renew') {
      await financeApi.payPlan({
        userId: selectedMember.value!.id,
        amountReceived: amount.value,
        paymentMethod: paymentMethod.value,
        idempotencyKey,
        // Precio acordado (2026-09-07): renovación a precio distinto, con motivo.
        ...(precioAcordado.value && typeof precioAcordadoMonto.value === 'number'
          ? {
              priceOverrideAmount: precioAcordadoMonto.value,
              priceOverrideReason: precioAcordadoMotivo.value.trim(),
            }
          : {}),
        // Prorrateo hasta fin de mes (2026-09-07): el proporcional editado viaja
        // en priceOverrideAmount sin motivo; el server fija el vencimiento.
        ...(renewProrate.value && typeof renewProratedPrice.value === 'number'
          ? { prorateToMonthEnd: true, priceOverrideAmount: renewProratedPrice.value }
          : {}),
        // CR-CAJA: sede del cobro elegida (default = sede del socio).
        ...(sucursalId.value != null ? { branchId: sucursalId.value } : {}),
        ...(chosenBankAccountId != null ? { bankAccountId: chosenBankAccountId } : {}),
      });
    } else if (mode.value === 'misc') {
      await financeApi.miscCharge({
        memberId: selectedMember.value!.id,
        amount: amount.value,
        concepto: concepto.value.trim(),
        paymentMethod: paymentMethod.value,
        currency: autocompletar.value?.currency ?? 'ARS',
        idempotencyKey,
        miscReason: miscReason.value ?? defaultMiscReason(),
        // CR-CAJA: sede del cobro elegida (default = sede del socio).
        ...(sucursalId.value != null ? { branchId: sucursalId.value } : {}),
        ...(chosenBankAccountId != null ? { bankAccountId: chosenBankAccountId } : {}),
      });
    } else {
      // ALTA + plan: alumno existente (userId) XOR alumno nuevo (firstName+...).
      if (sucursalId.value == null || !selectedPlan.value) return;
      const alumno = selectedMember.value
        ? { userId: selectedMember.value.id }
        : {
            firstName: newStudent.value.firstName.trim(),
            lastName: newStudent.value.lastName.trim(),
            dni: newStudent.value.dni.trim(),
          };
      const body: CoachAltaInput = {
        ...alumno,
        branchId: sucursalId.value,
        planId: selectedPlan.value.id,
        zero: zeroPrice.value,
        paymentMethod: paymentMethod.value,
        amountReceived: amount.value,
        idempotencyKey,
        ...(prorateToMonthEnd.value
          ? {
              prorateToMonthEnd: true,
              ...(proratedPrice.value != null ? { priceOverrideAmount: proratedPrice.value } : {}),
            }
          : {}),
        ...(selectedPlan.value.bookingMode === 'fixed' ? { scheduleIds: scheduleIds.value } : {}),
        ...(chosenBankAccountId != null ? { bankAccountId: chosenBankAccountId } : {}),
      };
      const resp = await financeApi.altaConPlan(body);
      trialBookings = resp.subscription?.trialBookings;
      if (resp.createdNew && resp.transaction) {
        createdNewTicketIds.value = new Set(createdNewTicketIds.value).add(resp.transaction.id);
      }
    }
    const successMsg =
      mode.value === 'alta'
        ? 'Alumno y plan cargados — pendiente de validación'
        : 'Cobro registrado — pendiente de validación';
    $q.notify({ type: 'positive', message: successMsg });
    // SP pendiente del alumno: avisarle a gestión qué pasó con ella.
    showTrialBookingChanges($q, trialBookings);
    await refreshMyLoads();
    resetForm();
    resetToPortada();
    // Renovaciones: con `?returnTo=` válido, vuelve sola a la pantalla de
    // origen (la fila ya muestra "Renovó" al recargar). Después del reset,
    // para que el guard de "abandonar cobro" no salte.
    if (returnTo.value) await router.push(returnTo.value);
  } catch (err: unknown) {
    // Retry re-uses the SAME key, so a load that actually succeeded server-side
    // before a timeout is a safe idempotent no-op on the next tap.
    const message = extractError(err, 'No se pudo registrar el cobro. Reintentá.');
    if (isExpectedClientError(err)) {
      // Business rejection (400/409), e.g. "Ya existe una renovación
      // programada." — show the backend's actionable message and log as warn
      // (console only, not Sentry). "Reintentá" would be misleading here.
      log.warn('Cobro rechazado', { error: message });
    } else {
      log.error('Error registrando cobro', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
    $q.notify({ type: 'negative', message });
  } finally {
    submitting.value = false;
  }
}

function resetForm() {
  selectedMember.value = null;
  resetChargeFields();
  resetAltaFields();
  paymentMethod.value = null;
  bankAccounts.value = [];
  selectedBankAccountId.value = null;
  memberSearchResults.value = [];
  searchQuery.value = '';
  // Toggle EXPLÍCITO del picker cross-sede — vuelve a apagado en cada cobro
  // nuevo (feat/admin-sede-visitantes).
  searchOtherBranches.value = false;
}

// ─── Mis cargas list ──────────────────────────────────────────────────────
async function refreshMyLoads() {
  loadingMyLoads.value = true;
  try {
    const result = await financeApi.listMyLoads();
    myLoads.value = result.rows;
  } catch (err: unknown) {
    log.error('Error cargando mis cargas', {
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    loadingMyLoads.value = false;
  }
}

function ticketConcept(ticket: TransactionListItem): string {
  if (ticket.kind === 'advance_payment') {
    return ticket.notes ?? 'Cobro suelto';
  }
  return 'Pago de plan';
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}

// ─── Listado agrupado por día (COBRO-03) ────────────────────────────────────
interface LoadDayGroup {
  key: string;
  label: string;
  rows: TransactionListItem[];
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function dayKey(d: Date): string {
  if (Number.isNaN(d.getTime())) return 'invalid';
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(d: Date): string {
  if (Number.isNaN(d.getTime())) return '—';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(d, today)) return 'Hoy';
  if (sameDay(d, yesterday)) return 'Ayer';
  // p.ej. "mar 1 jul" (es-AR). Se limpian los puntos de las abreviaturas.
  return d
    .toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(/\./g, '');
}

// myLoads ya viene ordenado por recencia; el grouping preserva ese orden.
const groupedLoads = computed<LoadDayGroup[]>(() => {
  const groups: LoadDayGroup[] = [];
  const byKey = new Map<string, LoadDayGroup>();
  for (const t of myLoads.value) {
    const d = new Date(t.createdAt);
    const key = dayKey(d);
    let g = byKey.get(key);
    if (!g) {
      g = { key, label: dayLabel(d), rows: [] };
      byKey.set(key, g);
      groups.push(g);
    }
    g.rows.push(t);
  }
  return groups;
});

function methodLabel(method: PaymentMethod): string {
  return PAYMENT_METHOD_LABELS[method] ?? method;
}

function methodColor(method: PaymentMethod): string {
  return PAYMENT_METHOD_COLORS[method] ?? 'grey';
}

// ALUM-03 / D-04: cargar la regla de recargo por tarjeta (default OFF si falla).
async function loadCardSurchargeRule() {
  try {
    cardSurchargeEnabled.value = await pricingApi.getCardSurchargeEnabled();
  } catch (err: unknown) {
    // Conservador: OFF ante error → no aplicar un recargo que no pudimos confirmar.
    cardSurchargeEnabled.value = false;
    log.error('Error cargando la regla de recargo por tarjeta', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// D-05: cargar la regla de Precio Zero (default OFF si falla → esconde el toggle).
async function loadZeroPriceRule() {
  try {
    zeroPriceEnabled.value = await pricingApi.getZeroPriceEnabled();
  } catch (err: unknown) {
    // Conservador: OFF ante error → no ofrecer una opción que no pudimos confirmar.
    zeroPriceEnabled.value = false;
    log.error('Error cargando la regla de Precio Zero', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// Renovaciones (SPEC 2026-09-24): deep-link opcional `?returnTo=` — ruta a
// ofrecer tras un cobro exitoso (ver `onConfirm`). Validado acá (arranca con
// '/' y no con '//') para no armar un `router.push` con una URL externa.
const returnTo = computed<string | null>(() => {
  const raw = route.query.returnTo;
  const value = typeof raw === 'string' ? raw : '';
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  return value;
});

// ALUM-02 / D-02: deep-link `/cobros?memberId={id}`. Preselecciona el socio y
// entra al paso Socio del wizard. Un id inexistente/ajeno → toast + flujo normal
// (no rompe la página; searchMembers/getMember ya están scoped server-side).
async function applyMemberDeepLink() {
  const raw = route.query.memberId;
  const memberIdStr = typeof raw === 'string' ? raw.trim() : '';
  if (!memberIdStr) return;
  const memberId = Number(memberIdStr);
  if (!Number.isInteger(memberId) || memberId <= 0) return;
  try {
    const m = await membersApi.getMember(memberId);
    const option = buildMemberOption(m);
    if (option.isWellhub) {
      // Fase 204 (D-09): no se precarga una persona Wellhub en el cobro.
      redirectWellhubToFicha(option);
      return;
    }
    selectedMember.value = option;
    resetAltaFields();
    await loadAutocompletar(m.id);
    // Entrar al paso Socio (no dejar el wizard en la portada 0).
    slideDir.value = 'forward';
    currentStep.value = 1;
  } catch (err: unknown) {
    log.error('Error preseleccionando socio del deep-link', {
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({
      type: 'negative',
      message: 'No se encontró el socio indicado. Podés buscarlo manualmente.',
    });
  }
}

onMounted(() => {
  void loadCardSurchargeRule();
  void loadZeroPriceRule();
  // El deep link (?member=) entra al flujo sin pasar por startCobro().
  void loadJornadaSede();
  void applyMemberDeepLink();
});

// Initial load of the coach's recent loads for the portada listado.
void refreshMyLoads();
// Pre-cargar las sedes accesibles para el selector de Sede del alta.
void loadBranches();
</script>

<style scoped lang="scss">
.cobros-cta {
  display: block;
  width: 100%;
  max-width: 560px;
}

.cobros-body--desktop {
  gap: 32px; // xl column gap
  align-items: flex-start;
}

.cobros-step-col {
  flex: 1 1 auto;
  width: 100%;
  max-width: 560px;
}

.cobros-summary-col {
  flex: 0 0 320px;
  width: 320px;
}

.cobros-summary-panel {
  position: sticky;
  top: 88px;
  border-radius: 8px;
}

.cobros-progress {
  border-radius: 8px;
}

.cobros-day-header {
  position: sticky;
  top: 0;
  z-index: 1;
  border-radius: 8px;
}

.cobros-sticky-action {
  width: 100%;
  max-width: 560px;
  padding: 0 16px;
}

.cobros-step-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  font-size: 14px;

  &.is-current {
    background: var(--q-primary);
    color: white;
  }

  &.is-future {
    color: inherit;
    opacity: 0.55;
    border: 1px solid currentColor;
  }
}

// Step transitions — 200ms ease-out horizontal slide.
.cobro-slide-forward-enter-active,
.cobro-slide-forward-leave-active,
.cobro-slide-back-enter-active,
.cobro-slide-back-leave-active {
  transition:
    transform 200ms ease-out,
    opacity 200ms ease-out;
}
.cobro-slide-forward-enter-from {
  transform: translateX(24px);
  opacity: 0;
}
.cobro-slide-forward-leave-to {
  transform: translateX(-24px);
  opacity: 0;
}
.cobro-slide-back-enter-from {
  transform: translateX(-24px);
  opacity: 0;
}
.cobro-slide-back-leave-to {
  transform: translateX(24px);
  opacity: 0;
}

.cobro-fade-enter-active,
.cobro-fade-leave-active {
  transition: opacity 150ms ease-out;
}
.cobro-fade-enter-from,
.cobro-fade-leave-to {
  opacity: 0;
}

// Respect reduced-motion: no horizontal travel, plain fade.
@media (prefers-reduced-motion: reduce) {
  .cobro-slide-forward-enter-active,
  .cobro-slide-forward-leave-active,
  .cobro-slide-back-enter-active,
  .cobro-slide-back-leave-active {
    transition: opacity 120ms ease-out;
  }
  .cobro-slide-forward-enter-from,
  .cobro-slide-forward-leave-to,
  .cobro-slide-back-enter-from,
  .cobro-slide-back-leave-to {
    transform: none;
  }
}
</style>
