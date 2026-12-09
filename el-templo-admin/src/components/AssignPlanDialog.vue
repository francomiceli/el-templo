<template>
  <!-- Phase 111 REQ-2: stacked MemberFormDialog overlay rendered as a sibling
       so Quasar's dialog stack manages it independently from this dialog.
       Opening it does NOT unmount AssignPlanDialog — the assign state is
       preserved underneath. The watcher on props.memberBranchId refetches
       plans automatically once the parent re-binds with the updated branch. -->
  <MemberFormDialog
    v-if="props.member && props.branches"
    v-model="showEditFromAssign"
    :member="props.member"
    :branches="props.branches"
    @saved="onMemberEdited"
  />

  <q-dialog :model-value="modelValue" @update:model-value="$emit('update:modelValue', $event)">
    <q-card style="width: 700px; max-width: 95vw">
      <q-card-section>
        <div class="text-h6">{{ dialogTitle }}</div>
      </q-card-section>

      <q-separator />

      <q-stepper v-model="step" animated flat alternative-labels>
        <!-- ============================================================ -->
        <!-- Step 1: Select Plan -->
        <!-- ============================================================ -->
        <q-step :name="1" title="Seleccionar Plan" icon="list" :done="step > 1">
          <!-- Phase 111 REQ-2: virtual-branch members can't receive presencial
               plans. Drop the presencial entries (filteredPlans handles it)
               and surface the path to convert via the "Editar alumno" CTA.
               Quasar dialogs stack natively — MemberFormDialog opens on top
               and AssignPlanDialog stays mounted below with its state. -->
          <q-banner v-if="props.memberBranchIsVirtual" dense rounded class="bg-blue-1 q-mb-md">
            <template #avatar>
              <q-icon name="info" color="primary" />
            </template>
            Para asignar planes presenciales, primero cambiá la sede del alumno.
            <template #action>
              <q-btn
                flat
                color="primary"
                label="Editar alumno"
                :disable="!props.member"
                @click="showEditFromAssign = true"
              />
            </template>
          </q-banner>

          <div v-if="loadingPlans" class="flex flex-center q-pa-lg">
            <q-spinner-dots size="40px" color="primary" />
          </div>

          <template v-else>
            <!-- Fase 177 (D-01/D-11): toggle "Paquete de clases" — sólo para
                 el catálogo presencial (alta o cambio/renovación) y sedes
                 físicas. Reemplaza la grilla por tier con 2 selectores que
                 resuelven el planId real (watch en el script). -->
            <div v-if="showPaqueteToggle" class="q-mb-md">
              <q-btn-toggle
                v-model="paqueteMode"
                :options="[
                  { label: 'Plan normal', value: false },
                  { label: 'Paquete de clases', value: true },
                ]"
                no-caps
                unelevated
                spread
                toggle-color="primary"
                color="grey-3"
                text-color="grey-8"
                class="rounded-borders"
              />
            </div>

            <template v-if="paqueteMode">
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
                    dense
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
                    dense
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
                <div class="text-subtitle1 text-weight-bold">{{ resolvedPaquetePlan.name }}</div>
                <div class="text-caption">
                  {{ paqueteSemanas }} sem · {{ paqueteFrecuencia }}/sem ·
                  {{ paqueteTotalClases }} clases en total
                </div>
                <div class="text-h6 q-mt-xs">
                  {{ formatPrice(resolvedPaquetePlan.priceRegular, resolvedPaquetePlan.currency) }}
                </div>
              </q-card>
              <div v-else class="text-negative text-italic q-pa-md text-center">
                No hay un paquete configurado para esa combinación en esta sede.
              </div>
            </template>

            <template v-else>
              <div v-for="tier in plansByTier" :key="tier.tier" class="q-mb-md">
                <div class="text-subtitle2 text-weight-bold q-mb-xs">
                  <q-badge :color="tierColor(tier.tier)" :label="tierLabel(tier.tier)" />
                </div>
                <q-list bordered separator class="rounded-borders">
                  <q-item
                    v-for="plan in tier.plans"
                    :key="plan.id"
                    clickable
                    v-ripple
                    @click="selectPlan(plan)"
                  >
                    <q-item-section>
                      <q-item-label>{{ plan.name }}</q-item-label>
                      <q-item-label caption>
                        {{ plan.durationDays }} dias · {{ planClassesLabel(plan) }}
                        <template v-if="plan.planCategory === 'especial'">
                          · Línea: {{ plan.specialLine ?? 'Aura' }}
                        </template>
                      </q-item-label>
                    </q-item-section>
                    <q-item-section side>
                      <div class="text-weight-medium">
                        {{ formatPrice(plan.priceRegular, plan.currency ?? 'ARS') }}
                      </div>
                    </q-item-section>
                  </q-item>
                </q-list>
              </div>

              <div
                v-if="plansByTier.length === 0"
                class="text-center text-grey-5 text-italic q-pa-lg"
              >
                No hay planes activos disponibles
              </div>
            </template>
          </template>
        </q-step>

        <!-- ============================================================ -->
        <!-- Step 2: Pricing Preview -->
        <!-- ============================================================ -->
        <q-step :name="2" title="Precio y Opciones" icon="calculate" :done="step > 2">
          <template v-if="selectedPlan">
            <!-- Selected plan info -->
            <q-card flat bordered class="q-mb-md">
              <q-card-section>
                <div class="row items-center q-gutter-sm">
                  <div class="text-subtitle1 text-weight-bold">{{ selectedPlan.name }}</div>
                  <q-badge
                    :color="tierColor(selectedPlan.planTier)"
                    :label="tierLabel(selectedPlan.planTier)"
                  />
                </div>
                <div class="text-caption text-grey-7 q-mt-xs">
                  {{ selectedPlan.durationDays }} dias ·
                  {{ planClassesLabel(selectedPlan) }}
                  <template v-if="selectedPlan.planCategory === 'especial'">
                    · Línea: {{ selectedPlan.specialLine ?? 'Aura' }}
                  </template>
                </div>
              </q-card-section>
            </q-card>

            <!-- Price type selector -->
            <div class="q-mb-md">
              <div class="text-caption text-grey-7 q-mb-xs">Tipo de Precio</div>
              <q-btn-toggle
                v-model="assignForm.priceTypeApplied"
                toggle-color="primary"
                :options="priceTypeOptions"
                spread
                no-caps
                @update:model-value="onPricingOptionChange"
              />
            </div>

            <!-- Change mode: timing selector (replaces the free start-date
                 picker). Drives reset / keep-expiry / after-current. -->
            <template v-if="props.mode === 'change'">
              <div class="text-caption text-grey-7 q-mb-xs">Cómo aplicar el cambio</div>
              <q-option-group
                :model-value="changeMode"
                :options="changeModeOptions"
                color="primary"
                class="q-mb-sm"
                @update:model-value="onChangeMode"
              />
              <!-- 'mantener vencimiento': editable inherited expiry + the
                   difference to charge (no proration). -->
              <div v-if="isKeepMode" class="q-mb-md q-pl-md">
                <div class="row q-col-gutter-sm">
                  <div class="col-12 col-sm-6">
                    <q-input
                      v-model="keepExpiryDate"
                      label="Vencimiento"
                      type="date"
                      dense
                      outlined
                      :min="startDateMin"
                      :max="startDateMax"
                    />
                  </div>
                  <div class="col-12 col-sm-6">
                    <q-input
                      v-model.number="keepDiffAmount"
                      label="Diferencia a cobrar"
                      type="number"
                      dense
                      outlined
                      prefix="$"
                    />
                  </div>
                </div>
                <!-- Informational breakdown of the suggested difference -->
                <q-card
                  v-if="changePlanPreviewData?.allowed"
                  flat
                  bordered
                  class="bg-grey-1 q-mt-sm"
                >
                  <q-card-section class="q-py-sm">
                    <div class="row items-center justify-between">
                      <span class="text-caption text-grey-7">
                        {{ selectedPlan?.name }} ({{ priceTypeLabel }})
                      </span>
                      <span>{{ formatPrice(keepNewPlanPrice, displayCurrency) }}</span>
                    </div>
                    <div class="row items-center justify-between">
                      <span class="text-caption text-grey-7">
                        Ya pagó ({{ changePlanPreviewData.currentPlan.name }})
                      </span>
                      <span class="text-positive">
                        −{{ formatPrice(keepAlreadyPaid, displayCurrency) }}
                      </span>
                    </div>
                    <q-separator class="q-my-xs" />
                    <div class="row items-center justify-between text-weight-bold">
                      <span>Diferencia a cobrar</span>
                      <span>{{ formatPrice(chargeBase, displayCurrency) }}</span>
                    </div>
                  </q-card-section>
                </q-card>
                <div class="text-caption text-grey-7 q-mt-xs">
                  Se cobra la diferencia entre planes. No se prorratea por los días sin usar.
                </div>
                <div
                  v-if="(changePlanPreviewData?.currentPlan.outstandingDebt ?? 0) > 0"
                  class="text-caption text-negative q-mt-xs"
                >
                  Debe
                  {{
                    formatPrice(changePlanPreviewData!.currentPlan.outstandingDebt, displayCurrency)
                  }}
                  del plan actual: no cuenta como pagado. Esa deuda queda en 0 al confirmar el
                  cambio.
                </div>
              </div>

              <!-- 'después': fecha de inicio editable. Default = vencimiento
                   actual (arranca sin gap); el admin puede empujarla más
                   adelante para promos de socios que arrancan después. -->
              <div v-if="isAfterCurrentMode" class="q-mb-md q-pl-md">
                <q-input
                  v-model="afterCurrentStartDate"
                  label="Fecha de inicio"
                  type="date"
                  dense
                  outlined
                  :min="afterCurrentStartDateMin"
                  :max="afterCurrentStartDateMax"
                />
                <div class="text-caption text-grey-7 q-mt-xs">
                  Vencimiento estimado:
                  {{ afterCurrentEndDate ? formatDate(afterCurrentEndDate) : '—' }}
                </div>
                <q-banner v-if="afterCurrentHasGap" dense rounded class="bg-orange-1 q-mt-sm">
                  <template #avatar>
                    <q-icon name="info" color="warning" />
                  </template>
                  El plan actual vence el {{ formatDate(afterCurrentStartDateMin) }} y el nuevo
                  arranca el {{ formatDate(afterCurrentStartDate) }}: el alumno queda inactivo en el
                  medio.
                </q-banner>
              </div>
            </template>

            <!-- Assign mode: free start-date picker -->
            <template v-else>
              <q-input
                v-model="assignForm.startDate"
                label="Fecha de inicio"
                type="date"
                dense
                outlined
                :min="startDateMin"
                :max="startDateMax"
                class="q-mb-xs"
                @update:model-value="onStartDateChange"
              />
              <div class="text-caption text-grey-7 q-mb-xs">
                Vencimiento estimado: {{ calculatedEndDate ? formatDate(calculatedEndDate) : '—' }}
              </div>
              <q-banner v-if="isFutureStart" dense rounded class="bg-blue-1 q-mb-md">
                <template #avatar>
                  <q-icon name="schedule" color="primary" />
                </template>
                La membresía quedará programada y se activará automáticamente el
                {{ formatDate(assignForm.startDate) }}.
              </q-banner>
              <div v-else class="q-mb-md" />
            </template>

            <!-- Pricing options (boarding / AURA / override / live preview).
                 Hidden in 'mantener vencimiento': there the charge is the
                 manual difference, not a discounted plan price. -->
            <template v-if="!isKeepMode">
              <!-- Prorrateo hasta fin de mes (solo alta): la vigencia termina el
                   último día del mes y se cobra el proporcional editable. Es
                   excluyente con boarding pass / AURA / precio personalizado, que
                   se ocultan mientras está activo. -->
              <div v-if="props.mode !== 'change'" class="q-mb-md">
                <q-toggle
                  v-model="assignForm.prorateToMonthEnd"
                  label="Prorratear hasta fin de mes"
                  @update:model-value="onProrateToggle"
                />
                <template v-if="assignForm.prorateToMonthEnd">
                  <div class="row q-col-gutter-sm q-mt-xs">
                    <div class="col-12 col-sm-5">
                      <q-input
                        v-model.number="proratedPrice"
                        label="Precio prorrateado"
                        type="number"
                        dense
                        outlined
                        prefix="$"
                        hint="Sugerido según los días restantes. Editable."
                      />
                    </div>
                  </div>
                  <div v-if="prorationInfo" class="text-caption text-grey-7 q-mt-xs">
                    Cobra {{ prorationInfo.daysCharged }} de {{ prorationInfo.daysInMonth }} días ·
                    precio del mes completo
                    {{ formatPrice(prorationInfo.basePrice, displayCurrency) }} · vence el
                    {{ formatDate(prorationInfo.endDate) }}
                  </div>
                </template>
              </div>

              <!-- Boarding Pass (WR-05, fase 156): retirado de la UI el 2026-09-07.
                   En prod se usó 36 veces (abril-junio 2026) y nunca más; el
                   descuento manual real es "Precio acordado" (613 usos, 274 con
                   motivo PROMO). El soporte del módulo AURA sigue en la API
                   (`boardingPass` en assignPlan), el toggle simplemente no se
                   ofrece: assignForm.boardingPass queda siempre en false. -->

              <!-- Fase 214 D-22 y fase 218 D-14: el descuento por Aura por tramos no
                   existe más; la API rechaza ese campo con 400. -->

              <!-- Price override -->
              <div v-if="!assignForm.prorateToMonthEnd" class="q-mb-md">
                <q-toggle
                  v-model="assignForm.useOverride"
                  label="Precio acordado"
                  @update:model-value="onOverrideToggle"
                />
                <template v-if="assignForm.useOverride">
                  <div class="row q-col-gutter-sm q-mt-xs">
                    <div class="col-12 col-sm-4">
                      <q-input
                        v-model.number="assignForm.priceOverrideAmount"
                        label="Monto"
                        type="number"
                        dense
                        outlined
                        prefix="$"
                      />
                    </div>
                    <div class="col-12 col-sm-8">
                      <q-input
                        v-model="assignForm.priceOverrideReason"
                        label="Motivo (requerido)"
                        dense
                        outlined
                        placeholder="Ej.: PROMO, alumno aire libre, staff"
                      />
                    </div>
                  </div>
                </template>
              </div>

              <!-- Live pricing preview -->
              <q-card flat bordered class="bg-grey-1">
                <q-card-section>
                  <div class="text-subtitle2 text-weight-bold q-mb-sm">Resumen de Precio</div>
                  <div class="row q-gutter-x-lg">
                    <div>
                      <div class="text-caption text-grey-7">Precio base</div>
                      <div>{{ formatPrice(pricingDisplay.basePrice, displayCurrency) }}</div>
                    </div>
                    <div v-if="pricingDisplay.discountAmount > 0">
                      <div class="text-caption text-grey-7">Descuento</div>
                      <div class="text-positive">
                        -{{ formatPrice(pricingDisplay.discountAmount, displayCurrency) }}
                      </div>
                    </div>
                    <div v-if="pricingDisplay.invitationAmount > 0">
                      <div class="text-caption text-grey-7">
                        {{
                          invitationDiscountLabel(
                            pricingDisplay.invitationPercent,
                            pricingDisplay.invitationCapped
                          )
                        }}
                      </div>
                      <div class="text-positive">
                        -{{ formatPrice(pricingDisplay.invitationAmount, displayCurrency) }}
                      </div>
                    </div>
                    <div v-if="pricingDisplay.partnerAmount > 0">
                      <div class="text-caption text-grey-7">
                        Descuento partner ({{ pricingDisplay.partnerPercent }}%)
                      </div>
                      <div class="text-positive">
                        -{{ formatPrice(pricingDisplay.partnerAmount, displayCurrency) }}
                      </div>
                    </div>
                    <div>
                      <div class="text-caption text-grey-7">Precio final</div>
                      <div class="text-h6 text-weight-bold">
                        {{ formatPrice(pricingDisplay.finalPrice, displayCurrency) }}
                      </div>
                    </div>
                  </div>
                  <div v-if="pricingInvitationDetail" class="q-mt-sm">
                    <InvitationDiscountDetail :detail="pricingInvitationDetail" />
                  </div>
                </q-card-section>
              </q-card>
            </template>
          </template>
        </q-step>

        <!-- ============================================================ -->
        <!-- Step 3 (conditional): Schedule Slot Picker -->
        <!-- ============================================================ -->
        <q-step
          v-if="showScheduleStep"
          :name="3"
          :title="scheduleStepTitle"
          icon="calendar_today"
          :done="step > 3"
        >
          <!-- Change-mode helper: alumno had turnos pre-populated. -->
          <q-banner
            v-if="props.mode === 'change' && prePopulatedFromCurrent"
            class="bg-blue-1 text-blue-10 q-mb-sm"
            dense
            rounded
          >
            <template #avatar>
              <q-icon name="info" color="primary" />
            </template>
            Cargamos los turnos que ya tenia el alumno. Podes confirmarlos tal cual o modificarlos
            antes de continuar.
          </q-banner>

          <!-- Count exceeded: pre-populated more than the new plan allows. -->
          <q-banner
            v-if="
              props.mode === 'change' &&
              requiredSlotCount > 0 &&
              selectedScheduleIds.length > requiredSlotCount
            "
            class="bg-orange-1 text-orange-10 q-mb-sm"
            dense
            rounded
          >
            <template #avatar>
              <q-icon name="warning" color="warning" />
            </template>
            Tenes {{ selectedScheduleIds.length }} turnos seleccionados pero este plan permite hasta
            {{ requiredSlotCount }}. Desmarca los que sobran para continuar.
          </q-banner>

          <!-- Change-mode hint about deactivated/cross-branch slots. -->
          <div
            v-if="props.mode === 'change' && prePopulatedFromCurrent"
            class="text-caption text-grey-7 q-mb-sm"
          >
            Si algun turno no aparece marcado abajo, puede haber sido desactivado o pertenecer a
            otra sucursal. Selecciona uno nuevo en su lugar.
          </div>

          <div v-if="!isFixedMode" class="text-caption text-grey-7 q-mb-sm">
            Opcional — podes fijar hasta {{ requiredSlotCount }} clases semanales o dejarlo vacio.
          </div>

          <FixedSchedulePicker
            ref="schedulePickerRef"
            v-model="selectedScheduleIds"
            :branch-id="memberBranchId"
            :required-count="requiredSlotCount"
            :allow-partial="!isFixedMode"
            :title="schedulePickerTitle"
            :branch-name="memberBranchName"
            :multi-branch="selectedPlanIsMultiBranch"
            :available-branches="multiBranchPickerOptions"
            class="q-mb-md"
          />
        </q-step>

        <!-- ============================================================ -->
        <!-- Step 3/4: Confirm -->
        <!-- ============================================================ -->
        <q-step :name="confirmStep" title="Confirmar" icon="check_circle">
          <template v-if="selectedPlan">
            <!-- Loading preview spinner for change mode -->
            <div v-if="props.mode === 'change' && loadingPreview" class="flex flex-center q-pa-lg">
              <q-spinner-dots size="40px" color="primary" />
            </div>

            <!-- The change-mode (reset / keep-expiry / after-current) is now
                 chosen in step 2; Confirm only reviews + records the cobro. -->

            <!-- Downgrade blocked message (only applies to immediate change — after_current has no proration so downgrade is allowed) -->
            <q-card
              v-if="
                props.mode === 'change' &&
                startMode === 'now' &&
                changePlanPreviewData &&
                !changePlanPreviewData.allowed
              "
              flat
              bordered
              class="q-mb-md bg-red-1"
            >
              <q-card-section>
                <div class="row items-center q-gutter-sm q-mb-sm">
                  <q-icon name="block" color="negative" size="sm" />
                  <div class="text-subtitle2 text-negative text-weight-bold">
                    Cambio no permitido
                  </div>
                </div>
                <div class="text-body2">{{ changePlanPreviewData.reason }}</div>
                <div
                  v-if="changePlanPreviewData.expiryDate"
                  class="text-caption text-grey-7 q-mt-sm"
                >
                  Vencimiento actual: {{ formatDate(changePlanPreviewData.expiryDate) }}
                </div>
              </q-card-section>
            </q-card>

            <!-- Change plan (now, reset): summary with proration -->
            <q-card
              v-if="
                props.mode === 'change' &&
                changeMode === 'now_reset' &&
                changePlanPreviewData?.allowed
              "
              flat
              bordered
              class="q-mb-md"
            >
              <q-card-section>
                <div class="text-subtitle1 text-weight-bold q-mb-md">Resumen de Cambio de Plan</div>
                <q-list dense>
                  <q-item>
                    <q-item-section>Plan actual</q-item-section>
                    <q-item-section side>
                      {{ changePlanPreviewData.currentPlan.name }} —
                      {{
                        formatPrice(changePlanPreviewData.currentPlan.pricePaid, displayCurrency)
                      }}
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>Credito prorrateado</q-item-section>
                    <q-item-section side class="text-positive">
                      -{{
                        formatPrice(
                          changePlanPreviewData.proration!.remainingValue,
                          displayCurrency
                        )
                      }}
                      <span class="text-caption text-grey-6 q-ml-xs">
                        ({{ changePlanPreviewData.proration!.remainingDetail }})
                      </span>
                    </q-item-section>
                  </q-item>
                  <!-- Caso Camila Gallardo: el crédito asume el plan actual pago; lo que
                       todavía debe se suma al cobro y la deuda vieja queda en 0. -->
                  <q-item v-if="changePlanPreviewData.currentPlan.outstandingDebt > 0">
                    <q-item-section>Deuda del plan actual</q-item-section>
                    <q-item-section side class="text-negative">
                      +{{
                        formatPrice(
                          changePlanPreviewData.currentPlan.outstandingDebt,
                          displayCurrency
                        )
                      }}
                    </q-item-section>
                  </q-item>
                  <q-separator spaced />
                  <q-item>
                    <q-item-section>Nuevo plan</q-item-section>
                    <q-item-section side class="text-weight-medium">
                      {{ changePlanPreviewData.targetPlan.name }}
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>Precio del plan</q-item-section>
                    <q-item-section side>
                      {{
                        formatPrice(changePlanPreviewData.targetPlan.priceRegular, displayCurrency)
                      }}
                    </q-item-section>
                  </q-item>
                  <q-item
                    v-if="
                      changePlanPreviewData.winningDiscount === 'invitation' &&
                      changePlanPreviewData.invitationDiscountAmount > 0
                    "
                  >
                    <q-item-section>
                      {{
                        invitationDiscountLabel(
                          changePlanPreviewData.invitationDiscountPercent,
                          changePlanPreviewData.invitationDiscountCapped
                        )
                      }}
                    </q-item-section>
                    <q-item-section side class="text-positive">
                      -{{
                        formatPrice(changePlanPreviewData.invitationDiscountAmount, displayCurrency)
                      }}
                    </q-item-section>
                  </q-item>
                  <div v-if="changeInvitationDetail" class="q-px-md q-pb-xs">
                    <InvitationDiscountDetail :detail="changeInvitationDetail" />
                  </div>
                  <q-item v-if="changePlanPreviewData.partnerDiscountAmount > 0">
                    <q-item-section>
                      Descuento partner ({{ changePlanPreviewData.partnerDiscountPercent }}%)
                    </q-item-section>
                    <q-item-section side class="text-positive">
                      -{{
                        formatPrice(changePlanPreviewData.partnerDiscountAmount, displayCurrency)
                      }}
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>Inicio</q-item-section>
                    <q-item-section side>{{ formatDate(assignForm.startDate) }}</q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>Vencimiento</q-item-section>
                    <q-item-section side>{{ formatDate(calculatedEndDate) }}</q-item-section>
                  </q-item>
                  <q-item v-if="showScheduleStep && selectedScheduleIds.length > 0">
                    <q-item-section>Horarios fijos</q-item-section>
                    <q-item-section side class="text-weight-medium">
                      {{ formatSelectedSchedules() }}
                    </q-item-section>
                  </q-item>
                  <q-separator spaced />
                  <q-item class="bg-blue-1 rounded-borders q-pa-sm">
                    <q-item-section class="text-weight-bold text-h6">Total a cobrar</q-item-section>
                    <q-item-section side class="text-weight-bold text-h5 text-primary">
                      {{ formatPrice(changePlanPreviewData.netAmount!, displayCurrency) }}
                    </q-item-section>
                  </q-item>
                </q-list>
              </q-card-section>
            </q-card>

            <!-- Change plan (now, keep expiry): inherit expiry, charge the difference -->
            <q-card
              v-if="isKeepMode && changePlanPreviewData?.allowed"
              flat
              bordered
              class="q-mb-md"
            >
              <q-card-section>
                <div class="text-subtitle1 text-weight-bold q-mb-md">
                  Cambio Manteniendo Vencimiento
                </div>
                <q-list dense>
                  <q-item>
                    <q-item-section>Plan actual</q-item-section>
                    <q-item-section side>
                      {{ changePlanPreviewData.currentPlan.name }} —
                      {{
                        formatPrice(changePlanPreviewData.currentPlan.pricePaid, displayCurrency)
                      }}
                    </q-item-section>
                  </q-item>
                  <q-separator spaced />
                  <q-item>
                    <q-item-section>Nuevo plan</q-item-section>
                    <q-item-section side class="text-weight-medium">
                      {{ changePlanPreviewData.targetPlan.name }}
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>Vencimiento (se mantiene)</q-item-section>
                    <q-item-section side>{{ formatDate(keepExpiryDate) }}</q-item-section>
                  </q-item>
                  <q-item v-if="showScheduleStep && selectedScheduleIds.length > 0">
                    <q-item-section>Horarios fijos</q-item-section>
                    <q-item-section side class="text-weight-medium">
                      {{ formatSelectedSchedules() }}
                    </q-item-section>
                  </q-item>
                  <q-separator spaced />
                  <q-item class="bg-blue-1 rounded-borders q-pa-sm">
                    <q-item-section class="text-weight-bold text-h6">
                      Diferencia a cobrar
                    </q-item-section>
                    <q-item-section side class="text-weight-bold text-h5 text-primary">
                      {{ formatPrice(chargeBase, displayCurrency) }}
                    </q-item-section>
                  </q-item>
                </q-list>
              </q-card-section>
            </q-card>

            <!-- Change plan (after_current): queued summary, no proration, full price -->
            <q-card
              v-if="props.mode === 'change' && startMode === 'after_current' && selectedPlan"
              flat
              bordered
              class="q-mb-md"
            >
              <q-card-section>
                <div class="text-subtitle1 text-weight-bold q-mb-md">Cambio Programado</div>
                <q-list dense>
                  <q-item>
                    <q-item-section>Plan actual</q-item-section>
                    <q-item-section side>
                      {{ changePlanPreviewData?.currentPlan.name ?? '—' }}
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>Activo hasta</q-item-section>
                    <q-item-section side>
                      {{ props.currentSubEndDate ? formatDate(props.currentSubEndDate) : '—' }}
                    </q-item-section>
                  </q-item>
                  <q-separator spaced />
                  <q-item>
                    <q-item-section>Nuevo plan</q-item-section>
                    <q-item-section side class="text-weight-medium">
                      {{ selectedPlan.name }}
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>Inicia</q-item-section>
                    <q-item-section side class="text-weight-medium">
                      {{ formatDate(afterCurrentStartDate) }}
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>Vencimiento</q-item-section>
                    <q-item-section side>
                      {{ formatDate(afterCurrentEndDate) }}
                    </q-item-section>
                  </q-item>
                  <q-item v-if="showScheduleStep && selectedScheduleIds.length > 0">
                    <q-item-section>Horarios fijos</q-item-section>
                    <q-item-section side class="text-weight-medium">
                      {{ formatSelectedSchedules() }}
                    </q-item-section>
                  </q-item>
                  <q-item v-if="pricingDisplay.invitationAmount > 0">
                    <q-item-section>
                      {{
                        invitationDiscountLabel(
                          pricingDisplay.invitationPercent,
                          pricingDisplay.invitationCapped
                        )
                      }}
                    </q-item-section>
                    <q-item-section side class="text-positive">
                      -{{ formatPrice(pricingDisplay.invitationAmount, displayCurrency) }}
                    </q-item-section>
                  </q-item>
                  <div v-if="pricingInvitationDetail" class="q-px-md q-pb-xs">
                    <InvitationDiscountDetail :detail="pricingInvitationDetail" />
                  </div>
                  <q-item v-if="pricingDisplay.partnerAmount > 0">
                    <q-item-section>
                      Descuento partner ({{ pricingDisplay.partnerPercent }}%)
                    </q-item-section>
                    <q-item-section side class="text-positive">
                      -{{ formatPrice(pricingDisplay.partnerAmount, displayCurrency) }}
                    </q-item-section>
                  </q-item>
                  <q-separator spaced />
                  <q-item class="bg-blue-1 rounded-borders q-pa-sm">
                    <q-item-section class="text-weight-bold text-h6"
                      >Total a cobrar ahora</q-item-section
                    >
                    <q-item-section side class="text-weight-bold text-h5 text-primary">
                      {{ formatPrice(pricingDisplay.finalPrice, displayCurrency) }}
                    </q-item-section>
                  </q-item>
                </q-list>
              </q-card-section>
            </q-card>

            <!-- Assign mode: confirmation card -->
            <q-card v-if="props.mode !== 'change'" flat bordered class="q-mb-md">
              <q-card-section>
                <div class="text-subtitle1 text-weight-bold q-mb-md">Confirmacion</div>
                <q-list dense>
                  <q-item>
                    <q-item-section>Plan</q-item-section>
                    <q-item-section side class="text-weight-medium">
                      {{ selectedPlan.name }}
                    </q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>Inicio</q-item-section>
                    <q-item-section side>{{ formatDate(assignForm.startDate) }}</q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>Vencimiento</q-item-section>
                    <q-item-section side>{{ formatDate(calculatedEndDate) }}</q-item-section>
                  </q-item>
                  <q-item>
                    <q-item-section>Precio final</q-item-section>
                    <q-item-section side class="text-weight-bold text-h6">
                      {{ formatPrice(pricingDisplay.finalPrice, displayCurrency) }}
                    </q-item-section>
                  </q-item>
                  <q-item v-if="pricingDisplay.discountAmount > 0">
                    <q-item-section>Descuento</q-item-section>
                    <q-item-section side class="text-positive">
                      -{{ formatPrice(pricingDisplay.discountAmount, displayCurrency) }}
                    </q-item-section>
                  </q-item>
                  <q-item v-if="pricingDisplay.invitationAmount > 0">
                    <q-item-section>
                      {{
                        invitationDiscountLabel(
                          pricingDisplay.invitationPercent,
                          pricingDisplay.invitationCapped
                        )
                      }}
                    </q-item-section>
                    <q-item-section side class="text-positive">
                      -{{ formatPrice(pricingDisplay.invitationAmount, displayCurrency) }}
                    </q-item-section>
                  </q-item>
                  <div v-if="pricingInvitationDetail" class="q-px-md q-pb-xs">
                    <InvitationDiscountDetail :detail="pricingInvitationDetail" />
                  </div>
                  <q-item v-if="pricingDisplay.partnerAmount > 0">
                    <q-item-section>
                      Descuento partner ({{ pricingDisplay.partnerPercent }}%)
                    </q-item-section>
                    <q-item-section side class="text-positive">
                      -{{ formatPrice(pricingDisplay.partnerAmount, displayCurrency) }}
                    </q-item-section>
                  </q-item>
                  <q-item v-if="showScheduleStep && selectedScheduleIds.length > 0">
                    <q-item-section>Horarios fijos</q-item-section>
                    <q-item-section side class="text-weight-medium">
                      {{ formatSelectedSchedules() }}
                    </q-item-section>
                  </q-item>
                </q-list>
              </q-card-section>
            </q-card>

            <!-- ========================================================== -->
            <!-- BLOQUE COBRO (Phase 107 D-01..D-07) -->
            <!-- ========================================================== -->
            <q-card flat bordered class="q-mb-md">
              <q-card-section>
                <div class="text-subtitle1 text-weight-bold q-mb-md">Cobro</div>

                <!-- Plan gratuito (chargeBase = 0): leyenda deshabilitada (D-06) -->
                <div v-if="chargeBase === 0" class="bg-grey-2 q-pa-md rounded-borders q-mb-md">
                  <div class="row items-center q-gutter-sm">
                    <q-icon name="info" size="sm" />
                    <div class="text-body2">Plan gratuito - sin cobro</div>
                  </div>
                </div>

                <!-- ====================================================== -->
                <!-- Phase 146 (COBRO-03): imputar un cobro suelto pendiente -->
                <!-- Sólo en alta (assign), si el socio tiene cobros sueltos -->
                <!-- ====================================================== -->
                <div
                  v-if="props.mode !== 'change' && chargeBase > 0 && pendingMiscItems.length > 0"
                  class="q-mb-md"
                >
                  <q-select
                    v-model="selectedMiscChargeId"
                    :options="miscChargeOptions"
                    label="Aplicar un cobro pendiente (opcional)"
                    dense
                    outlined
                    clearable
                    emit-value
                    map-options
                    :loading="loadingMisc"
                    hint="Usá la plata de un cobro suelto del socio para cubrir el alta."
                  />
                  <!-- Caso German Blanco (2026-09-12): gestión asignó el plan sin aplicar
                       el anticipo → el cobro se cargó dos veces y el suelto quedó huérfano.
                       Aviso explícito mientras no haya cobro elegido. -->
                  <q-banner v-if="!isMiscApplied" dense rounded class="bg-yellow-1 q-mt-sm">
                    <template #avatar>
                      <q-icon name="warning" color="warning" />
                    </template>
                    <div class="text-body2">
                      Este socio tiene
                      {{
                        pendingMiscItems.length === 1
                          ? 'un cobro suelto pendiente'
                          : `${pendingMiscItems.length} cobros sueltos pendientes`
                      }}
                      por {{ formatPrice(pendingMiscTotal, displayCurrency) }}. Si el plan ya se
                      pagó con esa plata, elegilo arriba. Si no lo aplicás, el alta genera un cobro
                      nuevo y el suelto queda trabado en la bandeja.
                    </div>
                  </q-banner>
                  <q-banner v-if="isMiscApplied" dense rounded class="bg-blue-1 q-mt-sm">
                    <template #avatar>
                      <q-icon name="info" color="primary" />
                    </template>
                    <div class="text-body2">
                      Al asignar, ese cobro pendiente quedará cerrado y se imputará al plan con su
                      misma caja y método. El monto lo aporta el anticipo.
                    </div>
                  </q-banner>
                  <q-banner v-if="miscExceedsPrice" dense rounded class="bg-red-1 q-mt-sm">
                    <template #avatar>
                      <q-icon name="error" color="negative" />
                    </template>
                    <div class="text-body2">
                      El cobro seleccionado ({{
                        formatPrice(selectedMiscItem?.amount ?? 0, displayCurrency)
                      }}) excede el precio del plan. El alta será rechazada — aplicá el excedente
                      por separado o elegí otro cobro.
                    </div>
                  </q-banner>
                  <q-banner v-else-if="miscBelowPrice" dense rounded class="bg-yellow-1 q-mt-sm">
                    <template #avatar>
                      <q-icon name="warning" color="warning" />
                    </template>
                    <div class="text-body2">
                      El cobro seleccionado ({{
                        formatPrice(selectedMiscItem?.amount ?? 0, displayCurrency)
                      }}) es menor al precio del plan. El socio quedará deudor por la diferencia.
                    </div>
                  </q-banner>
                </div>

                <!-- Inputs (siempre visibles, deshabilitados si chargeBase = 0
                     o si se imputa un cobro suelto: el monto/método los aporta
                     el anticipo) -->
                <div class="row q-col-gutter-md">
                  <div class="col-12 col-sm-6">
                    <q-input
                      v-model.number="amountReceived"
                      label="Monto recibido"
                      type="number"
                      dense
                      outlined
                      prefix="$"
                      :max="chargeBase"
                      :min="0"
                      :disable="chargeBase === 0 || isMiscApplied"
                      :hint="
                        isMiscApplied
                          ? 'El monto lo aporta el cobro suelto imputado.'
                          : 'Por defecto se cobra el total. Modificá si el cobro es parcial.'
                      "
                    />
                  </div>
                  <div class="col-12 col-sm-6">
                    <q-select
                      v-model="assignForm.paymentMethod"
                      :options="paymentMethodOptions"
                      label="Metodo de pago *"
                      dense
                      outlined
                      emit-value
                      map-options
                      :disable="chargeBase === 0 || isMiscApplied"
                      :hint="isMiscApplied ? 'El método lo aporta el cobro suelto imputado.' : ''"
                    />
                  </div>
                </div>

                <!-- Preview saldo pendiente (CHARGE-02) -->
                <div
                  v-if="chargeBase > 0 && !isMiscApplied && amountReceived !== null"
                  class="q-mt-md text-body2"
                >
                  <span class="text-weight-medium">Saldo pendiente:</span>
                  {{ formatPrice(pendingBalance, displayCurrency) }}
                </div>
              </q-card-section>
            </q-card>

            <!-- Banner cobro parcial (D-03) — above-the-fold tras el bloque Cobro -->
            <q-card v-if="isPartialCharge" flat bordered class="q-mb-md bg-yellow-1">
              <q-card-section>
                <div class="row items-center q-gutter-sm q-mb-sm">
                  <q-icon name="warning" color="warning" size="sm" />
                  <div class="text-subtitle2 text-weight-bold">Cobro parcial</div>
                </div>
                <div class="text-body2">
                  El plan se asigna con saldo pendiente. El miembro quedará como deudor por
                  {{ formatPrice(pendingBalance, displayCurrency) }}.
                </div>
              </q-card-section>
            </q-card>

            <!-- Gestión de la deuda (modo de pago del saldo y promesa), igual que
                 al renovar. Solo si queda deuda y el rol es de caja. -->
            <DebtManagementOnChargeFields
              v-if="leavesDebt && canManageDebt"
              v-model:payment-method="debtPaymentMethod"
              v-model:promised-date="promisedPaymentDate"
              class="q-mb-md"
            />

            <!-- Notes -->
            <q-input
              v-model="assignForm.notes"
              label="Notas (opcional)"
              type="textarea"
              :rows="2"
              dense
              outlined
              class="q-mb-md"
            />
          </template>
        </q-step>
      </q-stepper>

      <q-separator />

      <q-card-actions class="q-pa-md row items-center">
        <q-btn flat label="Cerrar" color="grey" @click="$emit('update:modelValue', false)" />
        <q-space />
        <template v-if="step > 1">
          <q-btn flat label="Volver" color="grey-8" class="q-mr-sm" @click="goToPrevStep" />
        </template>
        <q-btn
          v-if="step === 2"
          color="primary"
          label="Continuar"
          :disable="
            (assignForm.useOverride && !assignForm.priceOverrideReason?.trim()) ||
            keepFieldsInvalid ||
            afterCurrentDateInvalid
          "
          @click="step = showScheduleStep ? 3 : confirmStep"
        />
        <q-btn
          v-else-if="step === 3 && showScheduleStep"
          color="primary"
          :label="
            !isFixedMode && selectedScheduleIds.length === 0
              ? 'Continuar sin turnos fijos'
              : 'Continuar'
          "
          :disable="!scheduleStepValid"
          @click="step = confirmStep"
        />
        <q-btn
          v-else-if="step === confirmStep"
          color="primary"
          label="Confirmar"
          icon="check"
          :loading="assigning"
          :disable="
            (props.mode === 'change' &&
              startMode === 'now' &&
              changePlanPreviewData?.allowed === false) ||
            isCobroInvalid
          "
          @click="onConfirm"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { showTrialBookingChanges, type TrialBookingChange } from 'src/utils/trial-booking-changes';
import { formatDate } from 'src/utils/format-date';
import { formatPrice, type Currency } from 'src/utils/format-price';
import { extractError, isExpectedClientError } from 'src/utils/extract-error';
import { useSubscriptionsApi } from 'src/composables/useSubscriptionsApi';
import { useTransactionsApi } from 'src/composables/useTransactionsApi';
import { usePricingSettingsApi } from 'src/composables/usePricingSettingsApi';
import {
  PLAN_TIER_LABELS,
  PRICE_TYPE_LABELS,
  isInvitationPlan,
  type PlanListItem,
  type PlanTier,
  type PriceType,
  type PricingPreview,
  type AssignProrationPreview,
  type AssignPlanInput,
  type ChangePlanPreview,
  type PlanCategory,
  planClassesLabel,
} from 'src/types/subscription';
import {
  PAYMENT_METHOD_LABELS,
  paymentMethodOptionsFor,
  type DebtPaymentMethod,
  type PaymentMethod,
  type PendingMiscItem,
} from 'src/types/transaction';
import { buildDebtManagementFields, canManageDebtOnCharge } from 'src/utils/debt-management-fields';
import { useAuthStore } from 'src/stores/useAuthStore';
import { DAY_SHORT_LABELS, type DayOfWeek } from 'src/types/scheduling';
import type { MemberProfile, BranchOption } from 'src/types/member';
import FixedSchedulePicker from 'src/components/scheduling/FixedSchedulePicker.vue';
import InvitationDiscountDetail from 'src/components/InvitationDiscountDetail.vue';
import { withClientPricingState } from 'src/utils/invitation-discount-detail';
// Phase 111 REQ-2: stacked MemberFormDialog overlay for the "Editar alumno"
// banner CTA. Lazy import to avoid a circular ref (MemberFormDialog does not
// import AssignPlanDialog, but the parent pages do — keep this localized).
import MemberFormDialog from 'src/components/MemberFormDialog.vue';
import DebtManagementOnChargeFields from 'src/components/DebtManagementOnChargeFields.vue';

const log = createLogger('AssignPlanDialog');
const $q = useQuasar();
const subsApi = useSubscriptionsApi();
const txApi = useTransactionsApi();
const pricingApi = usePricingSettingsApi();

// ALUM-03 / D-04: regla de recargo por tarjeta. Default conservador OFF: con la
// regla apagada no se ofrece ni aplica el precio "Tarjeta" (consistente con el
// server, que ya lo normaliza — plan 02). Se carga al abrir el dialog.
const cardSurchargeEnabled = ref(false);

async function loadCardSurchargeRule() {
  try {
    cardSurchargeEnabled.value = await pricingApi.getCardSurchargeEnabled();
  } catch (err: unknown) {
    // Conservador: OFF ante error → no ofrecer un recargo que no pudimos confirmar.
    cardSurchargeEnabled.value = false;
    log.error('Error cargando la regla de recargo por tarjeta', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// D-05: regla de Precio Zero. Default conservador OFF: con la regla apagada no
// se ofrece la opción "Zero" (consistente con el server, que ya normaliza
// zero→regular — plan 156-01). Se carga al abrir el dialog.
const zeroPriceEnabled = ref(false);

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

// =========================================================================
// Props & Emits
// =========================================================================

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    userId: number;
    memberBranchId: number;
    memberBranchName: string;
    boardingPassUsed: boolean;
    mode?: 'assign' | 'change';
    /**
     * Filter plans by category group: 'presencial' shows only presencial,
     * 'online' shows only online_* categories (excluye especial), 'especial'
     * muestra sólo los planes especiales (el pase de actividades, Plan 161-02).
     */
    categoryFilter?: 'presencial' | 'online' | 'especial';
    /** End date of the member's current subscription. Required for change mode to offer the "start after current ends" option. */
    currentSubEndDate?: string | null;
    /** Plan ID of the member's current subscription. In change mode it's filtered out of the list (no point changing to the same plan). */
    currentPlanId?: number | null;
    /**
     * Gap-fix 177 (D-11): categoría del plan que se está cambiando. Cuando es
     * 'paquete', el dialog arranca directo en paqueteMode (el "selector de
     * paquete" que D-11 pide reabrir) en vez del catálogo normal — sin esto,
     * el admin tendría que saber que debe tocar el toggle a mano.
     */
    currentPlanCategory?: PlanCategory | null;
    /**
     * Current sub's fixed-schedule IDs. In change mode the schedule step
     * pre-populates with these so admins can keep/edit the alumno's existing
     * turnos instead of starting blank — prevents accidental loss of fijos
     * on plan change/renewal (Mica's report).
     */
    currentScheduleIds?: number[];
    /**
     * Phase 111 REQ-2: when the member's current branch is virtual (e.g. Templo
     * Online), presencial plans are filtered out and a banner with an
     * "Editar alumno" CTA is shown. The CTA opens MemberFormDialog stacked
     * over this dialog so the admin can change the branch to a physical one
     * without losing the assign-plan context.
     */
    memberBranchIsVirtual?: boolean;
    /** Full member profile — required to render the inner MemberFormDialog stacked overlay. */
    member?: MemberProfile | null;
    /** Branches list — required by MemberFormDialog for the branch selector. */
    branches?: BranchOption[];
  }>(),
  {
    mode: 'assign',
    categoryFilter: undefined,
    currentSubEndDate: null,
    currentPlanId: null,
    currentPlanCategory: null,
    currentScheduleIds: () => [],
    memberBranchIsVirtual: false,
    member: null,
    branches: () => [],
  }
);

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  assigned: [];
  // El alumno fue editado desde el CTA "Editar alumno" del banner de sede
  // virtual (Phase 111 REQ-2). El padre DEBE recargar el perfil para
  // re-vincular memberBranchId/memberBranchIsVirtual — sin esto el banner
  // queda pegado a la sede vieja hasta un F5 de la página.
  'member-edited': [];
}>();

// =========================================================================
// State
// =========================================================================

const step = ref(1);
const plans = ref<PlanListItem[]>([]);
const loadingPlans = ref(false);
const selectedPlan = ref<PlanListItem | null>(null);
const pricingPreview = ref<PricingPreview | null>(null);
const changePlanPreviewData = ref<ChangePlanPreview | null>(null);
const loadingPreview = ref(false);
const assigning = ref(false);

// Schedule slot picker state
const selectedScheduleIds = ref<number[]>([]);
const schedulePickerRef = ref<InstanceType<typeof FixedSchedulePicker> | null>(null);

const assignForm = ref({
  priceTypeApplied: 'regular' as PriceType,
  startDate: new Date().toISOString().split('T')[0],
  paymentMethod: 'cash' as PaymentMethod,
  boardingPass: false,
  useOverride: false,
  priceOverrideAmount: null as number | null,
  priceOverrideReason: '',
  // Alta prorrateada hasta fin de mes (solo modo assign).
  prorateToMonthEnd: false,
  notes: '',
});

// Alta prorrateada: datos del preview del server (fuente del sugerido y del
// vencimiento a fin de mes) y el precio editable que finalmente se cobra.
const prorationInfo = ref<AssignProrationPreview | null>(null);
const proratedPrice = ref<number | null>(null);

// Change-mode only: single source of truth for how the change applies.
//   'now_reset'     → fresh full period from today, proration credit (legacy).
//   'now_keep'      → inherit the current sub's expiry, charge the difference.
//   'after_current' → queue a scheduled sub that starts on current.endDate.
const changeMode = ref<'now_reset' | 'now_keep' | 'after_current'>('now_reset');

// 'now_keep': editable inherited expiry (pre-filled from the change preview)
// and the difference to charge (pre-filled = new plan price − amount paid).
const keepExpiryDate = ref<string>('');
const keepDiffAmount = ref<number | null>(null);

const isKeepMode = computed(() => props.mode === 'change' && changeMode.value === 'now_keep');

// 'mantener vencimiento': informational breakdown of the suggested difference
// (new plan price at the selected price type − amount already paid).
const keepNewPlanPrice = computed(() => getBasePrice());
// "Ya pagó" = lo efectivamente pagado: precio del plan actual menos lo que todavía
// debe (caso Camila Gallardo: Flex+ sin cobrar mostraba "Ya pagó 80.000"). Al
// confirmar, el server salda esa deuda vieja: la diferencia sugerida ya la incluye.
const keepAlreadyPaid = computed(() => {
  const current = changePlanPreviewData.value?.currentPlan;
  if (!current) return 0;
  return Math.max(0, current.pricePaid - (current.outstandingDebt ?? 0));
});
const priceTypeLabel = computed(() => PRICE_TYPE_LABELS[assignForm.value.priceTypeApplied]);

// Derived start mode for the payload + summary logic that still thinks in the
// original two-mode model. 'now_keep' is an immediate change, so it maps to 'now'.
const startMode = computed<'now' | 'after_current'>(() =>
  changeMode.value === 'after_current' ? 'after_current' : 'now'
);

// Domiciliación sólo en España: se deriva de la moneda del plan elegido, que el
// server ya fuerza a coincidir con el país de la sede del socio (fase 98 D-03/D-05).
// `displayCurrency` se define más abajo; el computed es lazy.
const paymentMethodOptions = computed(() =>
  paymentMethodOptionsFor(displayCurrency.value === 'EUR' ? 'ES' : 'AR')
);

// =========================================================================
// Cobro al asignar (Phase 107 D-01..D-07)
// =========================================================================

// Monto recibido en caja al asignar/cambiar plan. `null` = no inicializado;
// se pre-llena con `chargeBase` cuando el usuario entra al step Confirmar.
const amountReceived = ref<number | null>(null);

// =========================================================================
// Phase 146 (COBRO-03/04): imputar un cobro suelto pendiente al alta
// =========================================================================
//
// Sólo en modo 'assign' (el backend implementa la imputación en assignPlan,
// NO en changePlan). Al abrir el dialog se piden los cobros sueltos pendientes
// del socio; si hay, gestión puede elegir uno para cubrir el alta. Al aplicar,
// el backend anula el anticipo y recrea un plan_charge con su misma caja/monto/
// método — por eso deshabilitamos el input de monto recibido.

const pendingMiscItems = ref<PendingMiscItem[]>([]);
const loadingMisc = ref(false);
const selectedMiscChargeId = ref<number | null>(null);
// Caso German Blanco: pre-selección automática del anticipo (una sola vez por
// apertura) al entrar al step Confirmar — ver el watch de [step, chargeBase].
const miscAutoSelected = ref(false);
const pendingMiscTotal = computed(() =>
  pendingMiscItems.value.reduce((sum, m) => sum + m.amount, 0)
);

async function loadPendingMisc() {
  pendingMiscItems.value = [];
  selectedMiscChargeId.value = null;
  // Imputación sólo aplica al alta (assign). En change/renew no hay endpoint.
  if (props.mode === 'change') return;
  loadingMisc.value = true;
  try {
    pendingMiscItems.value = await txApi.getPendingMisc(props.userId);
  } catch (err: unknown) {
    // No bloquea el alta: si falla la lectura, simplemente no se ofrece el
    // selector y el flujo normal de cobro queda intacto.
    log.warn('No se pudieron cargar los cobros sueltos pendientes', {
      error: err instanceof Error ? err.message : String(err),
    });
    pendingMiscItems.value = [];
  } finally {
    loadingMisc.value = false;
  }
}

/** Opciones del selector: motivo + monto + método + fecha. */
const miscChargeOptions = computed(() =>
  pendingMiscItems.value.map((m) => {
    const motivo = m.miscReason === 'sin_plan' ? 'Sin plan' : 'Otro';
    const metodo = PAYMENT_METHOD_LABELS[m.paymentMethod] ?? m.paymentMethod;
    return {
      label: `${motivo} · ${formatPrice(m.amount, m.currency as Currency)} · ${metodo} · ${formatDate(m.transactionDate)}`,
      value: m.id,
    };
  })
);

const selectedMiscItem = computed<PendingMiscItem | null>(
  () => pendingMiscItems.value.find((m) => m.id === selectedMiscChargeId.value) ?? null
);

const isMiscApplied = computed(() => selectedMiscItem.value !== null);

// El anticipo aplicado no coincide con el precio del plan: si excede, el backend
// rechaza (400) → avisamos; si es menor, el socio queda deudor por la diferencia.
const miscExceedsPrice = computed(
  () => isMiscApplied.value && (selectedMiscItem.value?.amount ?? 0) > chargeBase.value
);
const miscBelowPrice = computed(
  () => isMiscApplied.value && (selectedMiscItem.value?.amount ?? 0) < chargeBase.value
);

// =========================================================================
// Phase 111 REQ-2: stacked MemberFormDialog state
// =========================================================================
//
// `showEditFromAssign` toggles the inner MemberFormDialog overlay. Quasar
// q-dialog stacks natively, so opening this while AssignPlanDialog is open
// keeps the assign dialog mounted underneath. After saving the edit the
// parent updates `props.memberBranchId` / `props.memberBranchIsVirtual` and
// the watcher below re-fetches plans automatically.

const showEditFromAssign = ref(false);

// =========================================================================
// Computed
// =========================================================================

interface TierGroup {
  tier: PlanTier;
  plans: PlanListItem[];
}

const dialogTitle = computed(() => {
  if (props.mode === 'change') return 'Cambiar Plan';
  if (props.categoryFilter === 'online') return 'Agregar Programa';
  if (props.categoryFilter === 'especial') return 'Vender Pase de Actividades';
  return 'Gestionar Plan';
});

// Fase 177 (D-01/D-11): 'paquete' es presencial-flexible (bookingMode
// 'flexible', igual que un flex actual) — tratarlo como "online" acá
// ocultaría el schedule step y el branch picker que sí le corresponden.
const isOnlinePlan = computed(() =>
  selectedPlan.value
    ? selectedPlan.value.planCategory !== 'presencial' &&
      selectedPlan.value.planCategory !== 'paquete'
    : false
);

const isFixedMode = computed(
  () => selectedPlan.value?.bookingMode === 'fixed' && !isOnlinePlan.value
);

// Multi-branch fixed anchors: when the plan flag is on, the picker offers
// a sede selector and accepts anchors across branches in the same country.
const selectedPlanIsMultiBranch = computed(() => selectedPlan.value?.multiBranch === true);

const multiBranchPickerOptions = computed(() =>
  (props.branches ?? []).filter((b) => !b.isVirtual).map((b) => ({ id: b.id, name: b.name }))
);

const showScheduleStep = computed(() => {
  if (isOnlinePlan.value) return false;
  // Gap-fix 177 (CR-01, decisión de Franco 2026-08-14): paquete es
  // FLEXIBLE-PURO — nunca ofrece anclas de turno fijo, ni siquiera
  // parciales. El backend (assertScheduleSelectionForPlan) rechaza
  // cualquier scheduleId no-vacío para paquete; el paso de anclas debe
  // quedar oculto para que el admin nunca llegue a ese estado.
  if (selectedPlan.value?.planCategory === 'paquete') return false;
  if (!selectedPlan.value?.classesPerWeek) return false;
  if (selectedPlan.value.bookingMode === 'fixed') return true;
  // Flexible: shown for both assign AND change modes. In change mode the
  // step pre-populates with `currentScheduleIds` so admins can keep the
  // alumno's existing turnos instead of silently losing them on plan
  // renewal/change (Mica's report — change-plan was previously stripping
  // anchors entirely for flexible plans).
  return selectedPlan.value.bookingMode === 'flexible';
});

const confirmStep = computed(() => (showScheduleStep.value ? 4 : 3));

function goToPrevStep(): void {
  // Mirrors the per-step "Volver" callbacks the stepper-navigation blocks
  // had before the action bar was unified.
  if (step.value === confirmStep.value) {
    step.value = showScheduleStep.value ? 3 : 2;
    return;
  }
  if (step.value === 3) {
    step.value = 2;
    return;
  }
  if (step.value === 2) {
    step.value = 1;
  }
}

const requiredSlotCount = computed(() => selectedPlan.value?.classesPerWeek ?? 0);

// D — change-plan flow signals.
const prePopulatedFromCurrent = computed(
  () => props.mode === 'change' && props.currentScheduleIds.length > 0
);

const scheduleStepTitle = computed(() => 'Horarios Fijos');

const schedulePickerTitle = computed(() =>
  props.mode === 'change'
    ? 'Horarios fijos del alumno'
    : 'Selecciona los horarios fijos para este plan'
);

const scheduleStepValid = computed(() => {
  if (isFixedMode.value) {
    return selectedScheduleIds.value.length === requiredSlotCount.value;
  }
  // Flexible: any count 0..requiredSlotCount is valid (partial anchors).
  return selectedScheduleIds.value.length <= requiredSlotCount.value;
});

const filteredPlans = computed(() => {
  let list = plans.value;
  // Fase 177 (D-01): las 18 filas 'paquete' (por país) nunca aparecen en la
  // grilla por tier ni en ningún filtro de categoría de este picker — se
  // ofrecen SOLO por el modo paquete (2 selectores, más abajo), que resuelve
  // el planId directamente desde `plans.value` sin pasar por este filtro.
  list = list.filter((p) => p.planCategory !== 'paquete');
  // Change mode: drop the current plan — there's no point "changing" to the
  // same plan the member already has.
  if (props.mode === 'change' && props.currentPlanId != null) {
    list = list.filter((p) => p.id !== props.currentPlanId);
  }
  // Phase 111 REQ-2: virtual-branch members cannot receive presencial plans.
  // Drop them from the list so the admin doesn't even see the option; the
  // banner above the empty list explains the CTA path (edit alumno → change
  // branch).
  if (props.memberBranchIsVirtual) {
    list = list.filter((p) => p.planCategory !== 'presencial');
  }
  if (!props.categoryFilter) return list;
  if (props.categoryFilter === 'presencial') {
    return list.filter((p) => p.planCategory === 'presencial');
  }
  if (props.categoryFilter === 'especial') {
    // Sólo los pases de actividades (Plan 161-02).
    return list.filter((p) => p.planCategory === 'especial');
  }
  // 'online' filter: show all non-presencial categories EXCEPT especial (el pase
  // se vende por su propio filtro, no mezclado con los programas online) y
  // EXCEPT paquete (ya excluido arriba — 'paquete' es presencial-flexible,
  // no un programa online; nunca debería colar acá, pero se deja explícito).
  return list.filter(
    (p) =>
      p.planCategory !== 'presencial' &&
      p.planCategory !== 'especial' &&
      p.planCategory !== 'paquete'
  );
});

const plansByTier = computed((): TierGroup[] => {
  const tierOrder: PlanTier[] = ['flex', 'foundation', 'performance', 'other'];
  const groups: TierGroup[] = [];

  for (const tier of tierOrder) {
    const tierPlans = filteredPlans.value.filter((p) => p.planTier === tier);
    if (tierPlans.length > 0) {
      groups.push({ tier, plans: tierPlans });
    }
  }

  return groups;
});

const priceTypeOptions = computed(() => {
  const opts = [{ label: PRICE_TYPE_LABELS.regular, value: 'regular' as PriceType }];
  // D-05: la opción Zero solo se ofrece con la regla prendida (simétrico a la de
  // tarjeta). El server ya normaliza zero→regular con la regla OFF (156-01).
  if (zeroPriceEnabled.value) {
    opts.push({ label: PRICE_TYPE_LABELS.zero, value: 'zero' as PriceType });
  }
  if (
    cardSurchargeEnabled.value &&
    selectedPlan.value?.priceCreditCard !== null &&
    selectedPlan.value?.priceCreditCard !== undefined
  ) {
    opts.push({ label: PRICE_TYPE_LABELS.credit_card, value: 'credit_card' as PriceType });
  }
  return opts;
});

// Fase 194 (D-08/D-21, Pitfall 6): el admin NO calcula descuentos. Los montos de
// invitación y partner salen DIRECTO del preview del servidor (gana UNO solo, con
// tope en dinero): si el cliente multiplicara porcentajes, el "monto recibido"
// precargado se desincronizaría del cobro y la API lo rechazaría.
function invitationDiscountLabel(percent: number, capped: boolean): string {
  return `Descuento por invitación (${percent}%)${capped ? ' · con tope' : ''}`;
}

const pricingDisplay = computed(() => {
  // Solo se muestra el descuento ganador: si AURA, partner o el boarding pass le
  // ganaron a la invitación, el servidor la devuelve en 0 y no hay línea.
  const invitationWon = pricingPreview.value?.winningDiscount === 'invitation';
  const invitationPercent = invitationWon
    ? (pricingPreview.value?.invitationDiscountPercent ?? 0)
    : 0;
  const invitationAmount = invitationWon
    ? (pricingPreview.value?.invitationDiscountAmount ?? 0)
    : 0;
  const invitationCapped = invitationWon && pricingPreview.value?.invitationDiscountCapped === true;
  const partnerWon = pricingPreview.value?.winningDiscount === 'partner';
  const partnerPercent = partnerWon ? (pricingPreview.value?.partnerDiscountPercent ?? 0) : 0;
  const partnerAmount = partnerWon ? (pricingPreview.value?.partnerDiscountAmount ?? 0) : 0;
  // Alta prorrateada: el precio base es el del mes completo (del preview) y el
  // final es el proporcional editable; sin descuentos automáticos.
  if (assignForm.value.prorateToMonthEnd) {
    const base = prorationInfo.value?.basePrice ?? getBasePrice();
    const final = proratedPrice.value ?? prorationInfo.value?.suggestedPrice ?? base;
    return {
      basePrice: base,
      discountAmount: Math.max(0, base - final),
      invitationPercent: 0,
      invitationAmount: 0,
      invitationCapped: false,
      partnerPercent: 0,
      partnerAmount: 0,
      finalPrice: final,
    };
  }
  if (assignForm.value.useOverride && assignForm.value.priceOverrideAmount !== null) {
    const base = getBasePrice();
    const override = assignForm.value.priceOverrideAmount;
    // Fase 194 D-20: el precio personalizado ES el precio final. Ni la invitación
    // ni el partner descuentan encima (el servidor solo materializa el vínculo).
    return {
      basePrice: base,
      discountAmount: base - override,
      invitationPercent: 0,
      invitationAmount: 0,
      invitationCapped: false,
      partnerPercent: 0,
      partnerAmount: 0,
      finalPrice: override,
    };
  }
  if (pricingPreview.value) {
    return {
      basePrice: pricingPreview.value.basePrice,
      discountAmount: pricingPreview.value.discountAmount,
      invitationPercent,
      invitationAmount,
      invitationCapped,
      partnerPercent,
      partnerAmount,
      finalPrice: pricingPreview.value.finalPrice,
    };
  }
  const base = getBasePrice();
  return {
    basePrice: base,
    discountAmount: 0,
    invitationPercent: 0,
    invitationAmount: 0,
    invitationCapped: false,
    partnerPercent: 0,
    partnerAmount: 0,
    finalPrice: base,
  };
});

// Explicación del descuento por invitación (solo informativa). Los previews del
// servidor se piden SIN prorrateo ni precio personalizado (el precio digitado es el
// final), así que con alguno activo el detalle tiene que decir lo mismo que muestra
// la pantalla: sin descuento. 'Mantener vencimiento' viaja como precio personalizado.
const clientPricingState = computed(() => ({
  prorated: assignForm.value.prorateToMonthEnd,
  priceOverride:
    isKeepMode.value ||
    (assignForm.value.useOverride && assignForm.value.priceOverrideAmount !== null),
}));

const pricingInvitationDetail = computed(() =>
  withClientPricingState(pricingPreview.value?.invitationDiscountDetail, clientPricingState.value)
);

// El resumen del cambio inmediato muestra los montos del change-plan-preview tal cual.
const changeInvitationDetail = computed(
  () => changePlanPreviewData.value?.invitationDiscountDetail ?? null
);

// Monto base a cobrar — Phase 107 D-02/D-07.
// - override: cobra exactamente lo digitado, sin prorata.
// - mode='change' + startMode='now' (proration activa) → netAmount del preview.
// - resto (assign / change-after_current) → finalPrice del pricingDisplay.
const chargeBase = computed<number>(() => {
  // 'mantener vencimiento': cobramos la diferencia manual, no el prorrateo.
  // Debe evaluarse ANTES de la rama de prorrateo (es también startMode 'now').
  // Fase 194 D-20: viaja como precio personalizado al servidor, así que ES el
  // precio final: la diferencia propia del admin, sin invitación encima y sin
  // pisarla con el netAmount del preview (que asume el plan sin override).
  if (isKeepMode.value) {
    return Math.max(0, keepDiffAmount.value ?? 0);
  }
  // Alta prorrateada hasta fin de mes: cobramos el proporcional editable, sin
  // AURA/invitación encima (el precio del input ES el final).
  if (assignForm.value.prorateToMonthEnd) {
    return proratedPrice.value ?? 0;
  }
  // Override: el precio digitado es el final (D-20), pricingDisplay no le resta nada.
  if (assignForm.value.useOverride && assignForm.value.priceOverrideAmount !== null) {
    return pricingDisplay.value.finalPrice;
  }
  if (
    props.mode === 'change' &&
    startMode.value === 'now' &&
    changePlanPreviewData.value?.netAmount != null
  ) {
    return changePlanPreviewData.value.netAmount;
  }
  return pricingDisplay.value.finalPrice ?? 0;
});

// Cobro parcial activo: hay algo a cobrar y el admin recibió menos. Phase 107 D-03.
const isPartialCharge = computed<boolean>(
  () =>
    chargeBase.value > 0 && amountReceived.value !== null && amountReceived.value < chargeBase.value
);

// Saldo pendiente en vivo (CHARGE-02). Nunca negativo.
const pendingBalance = computed<number>(() =>
  Math.max(0, chargeBase.value - (amountReceived.value ?? 0))
);

// Gestión de la deuda al cargar/cambiar plan (promesa de pago y modo de pago del
// saldo), igual que al renovar. Queda deuda con un cobro parcial o con un cobro
// suelto imputado menor al precio (el saldo lo calcula el API en los dos casos).
const authStore = useAuthStore();
const canManageDebt = computed(() => canManageDebtOnCharge(authStore.user?.role));
const leavesDebt = computed(() =>
  isMiscApplied.value ? miscBelowPrice.value : isPartialCharge.value
);
const debtPaymentMethod = ref<DebtPaymentMethod | null>(null);
const promisedPaymentDate = ref<string | null>(null);

function resetDebtFields() {
  debtPaymentMethod.value = null;
  promisedPaymentDate.value = null;
}

// Si deja de quedar deuda (se subió el monto al total) se vacían, para que no
// queden valores ocultos cargados.
watch(leavesDebt, (debt) => {
  if (!debt) resetDebtFields();
});

// Validación del bloque Cobro — bloquea Confirmar cuando inválido (D-04).
// chargeBase === 0 (plan gratuito): el bloque queda deshabilitado y NO bloquea Confirmar.
const isCobroInvalid = computed<boolean>(() => {
  if (chargeBase.value === 0) return false;
  // Phase 146: con un cobro suelto imputado, el monto/método los aporta el
  // anticipo (no se valida amountReceived). Sólo bloqueamos si el anticipo
  // excede el precio del plan (el backend lo rechazaría con 400).
  if (isMiscApplied.value) return miscExceedsPrice.value;
  if (amountReceived.value === null) return true;
  if (amountReceived.value < 0) return true;
  if (amountReceived.value > chargeBase.value) return true;
  return false;
});

// 'mantener vencimiento': block step 2 → Confirm until the inherited expiry is
// a future date and the difference is a valid non-negative amount. Mirrors the
// backend guard (endDateOverride must be after startDate).
const keepFieldsInvalid = computed<boolean>(() => {
  if (!isKeepMode.value) return false;
  if (!keepExpiryDate.value || keepExpiryDate.value <= offsetIso(0)) return true;
  if (keepDiffAmount.value === null || keepDiffAmount.value < 0) return true;
  return false;
});

const calculatedEndDate = computed(() => {
  // 'mantener vencimiento': el vencimiento es el heredado (editable), no el
  // período completo desde el inicio.
  if (isKeepMode.value) return keepExpiryDate.value;
  // Alta prorrateada: la vigencia es el último día del mes (del preview).
  if (assignForm.value.prorateToMonthEnd) return prorationInfo.value?.endDate ?? '';
  if (!selectedPlan.value || !assignForm.value.startDate) return '';
  const start = new Date(assignForm.value.startDate);
  const end = new Date(start);
  end.setDate(end.getDate() + selectedPlan.value.durationDays);
  return end.toISOString().split('T')[0];
});

// Mirrors backend assertStartDateWithinLimits (-90 / +90 from today).
const PAST_LIMIT_DAYS = 90;
const FUTURE_LIMIT_DAYS = 90;

function offsetIso(days: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

const startDateMin = computed(() => offsetIso(-PAST_LIMIT_DAYS));
const startDateMax = computed(() => offsetIso(FUTURE_LIMIT_DAYS));
const isFutureStart = computed(() => {
  if (!assignForm.value.startDate) return false;
  return assignForm.value.startDate > offsetIso(0);
});

// Change mode 'después': la fecha de inicio del nuevo plan. Por defecto es el
// vencimiento actual (arranca justo al terminar el plan vigente, sin gap), pero
// el admin puede empujarla MÁS ADELANTE (hotfix 2026-07-07, pedido del staff:
// promos para socios que viajan y quieren arrancar después). El backend
// (changePlanAfterCurrent) honra la fecha si es posterior al vencimiento y crea
// una sub 'scheduled' que el cron activa en esa fecha. Seedeada al seleccionar
// plan / cambiar de modo; editable sólo hacia adelante (min = vencimiento).
const afterCurrentStartDate = ref('');

// Piso del date-picker: no puede arrancar antes de que venza el plan actual (el
// backend rechazaría el solapamiento).
const afterCurrentStartDateMin = computed(() => props.currentSubEndDate ?? '');

// Techo del date-picker. El backend sólo aplica el límite +90 días a una fecha
// EMPUJADA (posterior al vencimiento); el default (= vencimiento) siempre es
// válido aunque el plan actual sea largo y venza más allá de +90. Por eso el
// techo es el mayor entre el vencimiento y hoy+90: en planes largos la fecha
// queda anclada al vencimiento (min = max), sin romper el flujo previo.
const afterCurrentStartDateMax = computed(() => {
  const floor = props.currentSubEndDate ?? '';
  return floor > startDateMax.value ? floor : startDateMax.value;
});

const isAfterCurrentMode = computed(
  () => props.mode === 'change' && changeMode.value === 'after_current'
);

// Hay gap si el admin empujó el inicio más allá del vencimiento actual: el socio
// queda inactivo entre el fin del plan vigente y el arranque del nuevo.
const afterCurrentHasGap = computed(
  () =>
    isAfterCurrentMode.value &&
    !!props.currentSubEndDate &&
    afterCurrentStartDate.value > props.currentSubEndDate
);

// Bloquea "Continuar" si la fecha 'después' es inválida (vacía, anterior al
// vencimiento actual, o fuera del límite +90).
const afterCurrentDateInvalid = computed<boolean>(() => {
  if (!isAfterCurrentMode.value) return false;
  if (!afterCurrentStartDate.value) return true;
  if (afterCurrentStartDate.value < afterCurrentStartDateMin.value) return true;
  if (afterCurrentStartDate.value > afterCurrentStartDateMax.value) return true;
  return false;
});

const afterCurrentEndDate = computed(() => {
  if (!selectedPlan.value || !afterCurrentStartDate.value) return '';
  const start = new Date(afterCurrentStartDate.value);
  const end = new Date(start);
  end.setDate(end.getDate() + selectedPlan.value.durationDays);
  return end.toISOString().split('T')[0];
});

const canOfferAfterCurrent = computed(() => {
  if (props.mode !== 'change') return false;
  if (!props.currentSubEndDate) return false;
  const today = new Date().toISOString().split('T')[0];
  return props.currentSubEndDate >= today;
});

// 'now_reset' expiry: a fresh full period from today.
const resetEndDate = computed(() => {
  if (!selectedPlan.value) return '';
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + selectedPlan.value.durationDays);
  return end.toISOString().split('T')[0];
});

// Change-mode radio options. 'now_keep' and 'after_current' require a current
// sub that hasn't expired yet (a future expiry to inherit / queue behind);
// when it already expired only a fresh reset makes sense.
const changeModeOptions = computed(() => {
  const opts = [
    {
      label: `Ahora, reiniciando el ciclo (vence ${resetEndDate.value ? formatDate(resetEndDate.value) : '—'})`,
      value: 'now_reset',
    },
  ];
  if (canOfferAfterCurrent.value) {
    opts.push({
      label: `Ahora, manteniendo el vencimiento (vence ${keepExpiryDate.value ? formatDate(keepExpiryDate.value) : '—'})`,
      value: 'now_keep',
    });
    opts.push({
      label: 'Más adelante (por defecto, al vencer el plan actual)',
      value: 'after_current',
    });
  }
  return opts;
});

// Currency used for every price in this dialog. Derived from the selected
// plan's currency (server-enforced to match the member's branch country per
// phase 98 D-03/D-05). Falls back to 'ARS' defensively before a plan is
// picked (no price displays before step 2).
const displayCurrency = computed<Currency>(
  () => (selectedPlan.value?.currency ?? 'ARS') as Currency
);

function formatSelectedSchedules(): string {
  const slots = schedulePickerRef.value?.slots ?? [];
  const names: string[] = [];
  for (const id of selectedScheduleIds.value) {
    const slot = slots.find((s) => s.id === id);
    if (slot) {
      const dayLabel = DAY_SHORT_LABELS[slot.dayOfWeek as DayOfWeek];
      names.push(`${slot.activityName} ${dayLabel} ${slot.startTime.slice(0, 5)}`);
    }
  }
  return names.join(', ');
}

// =========================================================================
// Helpers
// =========================================================================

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

function getBasePrice(): number {
  if (!selectedPlan.value) return 0;
  switch (assignForm.value.priceTypeApplied) {
    case 'regular':
      return selectedPlan.value.priceRegular;
    case 'zero':
      return selectedPlan.value.priceZero;
    case 'credit_card':
      // Con la regla OFF, degradar a regular por consistencia con la UI (el
      // server también normaliza — plan 02).
      return cardSurchargeEnabled.value
        ? (selectedPlan.value.priceCreditCard ?? selectedPlan.value.priceRegular)
        : selectedPlan.value.priceRegular;
  }
}

// =========================================================================
// Data loading
// =========================================================================

async function loadPlans() {
  loadingPlans.value = true;
  try {
    const loaded = await subsApi.getPlans(true, { branchId: props.memberBranchId });
    // Fase 194: el plan Invitación solo se asigna activando una invitación (el
    // servidor igual responde 400, 194-06): fuera de la grilla y del modo paquete.
    plans.value = loaded.filter((p) => !isInvitationPlan(p));
  } catch (err: unknown) {
    const message = extractError(err, 'Error cargando planes');
    if (isExpectedClientError(err)) {
      log.warn('Plans fetch rejected by server', { error: message });
    } else {
      log.error('Error loading plans for assignment', { error: message });
    }
    $q.notify({ type: 'negative', message, timeout: 5000 });
  } finally {
    loadingPlans.value = false;
  }
}

async function loadPricingPreview() {
  if (!selectedPlan.value) return;
  try {
    pricingPreview.value = await subsApi.getPricingPreview(
      props.userId,
      selectedPlan.value.id,
      assignForm.value.priceTypeApplied
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading pricing preview', { error: message });
  }
}

// Alta prorrateada: pide al server el precio sugerido + vencimiento a fin de mes
// y precarga el input editable con el sugerido. Se re-ejecuta al cambiar plan,
// fecha de inicio o tipo de precio mientras el prorrateo está activo.
async function loadProrationPreview() {
  if (!selectedPlan.value || !assignForm.value.startDate) return;
  try {
    const preview = await subsApi.getAssignProrationPreview(
      props.userId,
      selectedPlan.value.id,
      assignForm.value.startDate,
      assignForm.value.priceTypeApplied
    );
    prorationInfo.value = preview;
    proratedPrice.value = preview.suggestedPrice;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading proration preview', { error: message });
  }
}

// Toggle del prorrateo hasta fin de mes. Al activarlo, apaga las opciones
// excluyentes (boarding pass / AURA / precio personalizado) y pide el preview.
// Al desactivarlo, limpia el estado y restaura el preview de precio normal.
function onProrateToggle() {
  if (assignForm.value.prorateToMonthEnd) {
    assignForm.value.boardingPass = false;
    assignForm.value.useOverride = false;
    assignForm.value.priceOverrideAmount = null;
    assignForm.value.priceOverrideReason = '';
    amountReceived.value = null;
    loadProrationPreview();
  } else {
    prorationInfo.value = null;
    proratedPrice.value = null;
    amountReceived.value = null;
    loadPricingPreview();
  }
}

// La fecha de inicio solo afecta el precio en modo prorrateo (ahí recalcula el
// proporcional); en modo normal el precio no depende de la fecha.
function onStartDateChange() {
  if (assignForm.value.prorateToMonthEnd) {
    loadProrationPreview();
  }
}

// =========================================================================
// Actions
// =========================================================================

async function selectPlan(plan: PlanListItem) {
  selectedPlan.value = plan;
  assignForm.value.priceTypeApplied = 'regular';
  assignForm.value.boardingPass = false;
  assignForm.value.useOverride = false;
  assignForm.value.priceOverrideAmount = null;
  assignForm.value.priceOverrideReason = '';
  assignForm.value.prorateToMonthEnd = false;
  prorationInfo.value = null;
  proratedPrice.value = null;
  // D — change-plan flow: pre-populate the schedule step with the alumno's
  // current turnos so admins keep them by default instead of starting blank.
  // The picker stays fully editable; admin can desmark/re-pick before
  // confirming. Switching plans re-runs selectPlan and re-pre-populates,
  // so any unsaved edits get reset on plan switch (intentional fresh start).
  selectedScheduleIds.value =
    props.mode === 'change' && props.currentScheduleIds.length > 0
      ? [...props.currentScheduleIds]
      : [];

  if (props.mode === 'change') {
    // Default to a fresh full period from today; admin can switch to
    // 'mantener vencimiento' or 'after_current' in step 2.
    assignForm.value.startDate = new Date().toISOString().split('T')[0];
    changeMode.value = 'now_reset';
    // Seed la fecha 'después' con el vencimiento actual (default sin gap).
    afterCurrentStartDate.value = props.currentSubEndDate ?? '';

    // Fetch change plan preview
    loadingPreview.value = true;
    try {
      changePlanPreviewData.value = await subsApi.getChangePlanPreview(props.userId, plan.id);
      // Pre-fill the inherited expiry for the 'mantener vencimiento' option.
      keepExpiryDate.value = changePlanPreviewData.value?.expiryDate ?? '';
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      log.error('Error loading change plan preview', { error: message });
    } finally {
      loadingPreview.value = false;
    }
  }

  step.value = 2;
  loadPricingPreview();
}

// =========================================================================
// Fase 177 (D-01/D-11): modo "Paquete de clases" — 2 selectores (semanas
// 1-3, clases/semana 1-6) que resuelven el planId real de la matriz de 36
// filas (migración 0205) en vez de listar las 18 filas del país en la
// grilla por tier. Disponible en alta (mode='assign') Y en cambio/renovación
// (mode='change', D-11): activar el toggle reabre los selectores y, al
// elegir una combinación, dispara el mismo `selectPlan()` que un click en
// la grilla normal (assignForm reset, preview de cambio si corresponde,
// avance al step de precio). Mismo patrón que CobrosPage (177-03) — el
// precio NUNCA se calcula acá, sale de `resolvedPaquetePlan.priceRegular`.
// =========================================================================

const paqueteMode = ref(false);
const paqueteSemanas = ref(1);
const paqueteFrecuencia = ref(1);

const PAQUETE_SEMANAS_OPTIONS = [1, 2, 3].map((n) => ({ label: `${n} sem`, value: n }));
const PAQUETE_FRECUENCIA_OPTIONS = [1, 2, 3, 4, 5, 6].map((n) => ({
  label: `${n}/sem`,
  value: n,
}));

// Sólo tiene sentido para el catálogo presencial: paquete es
// presencial-flexible (D-01), no se vende en online/especial ni a socios de
// sede virtual (Phase 111 REQ-2 — no pueden recibir planes presenciales).
// El `.some(...)` es defensivo: si la sede no tuviera filas paquete para su
// país, el toggle no aparece en vez de mostrar un modo siempre vacío.
const showPaqueteToggle = computed(
  () =>
    (props.categoryFilter === undefined || props.categoryFilter === 'presencial') &&
    !props.memberBranchIsVirtual &&
    plans.value.some((p) => p.planCategory === 'paquete')
);

// Busca en `plans.value` (crudo) en vez de `filteredPlans` (que excluye
// paquete siempre, ver arriba) — `getPlans` ya acota el catálogo al país de
// la sede, así que semanas+frecuencia es unívoco entre las 18 filas.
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

// Gap-fix 177 (WR-01): activar paqueteMode (click en el toggle, o el
// auto-activate de D-11 al reabrir un cambio/renovación) ya NO pisa en
// silencio una selección de OTRA categoría — sólo autoselecciona el default
// (1 sem × 1/sem) si no había nada elegido antes, o si lo elegido ya era un
// paquete. Antes este watch reaccionaba a `paqueteMode` como dependencia
// directa junto con `resolvedPaquetePlan`, así que el simple hecho de tocar
// el toggle "para mirar el precio" reseteaba assignForm/turnos y (en modo
// change) disparaba el preview de red contra el plan default, reemplazando
// sin aviso lo que el admin ya había elegido en la grilla normal.
watch(paqueteMode, (active) => {
  if (!active) return;
  if (selectedPlan.value && selectedPlan.value.planCategory !== 'paquete') return;
  if (resolvedPaquetePlan.value) void selectPlan(resolvedPaquetePlan.value);
});

// Cambiar semanas/frecuencia mientras el modo paquete está activo es una
// acción explícita del admin — SIEMPRE empuja el nuevo planId resuelto por
// el mismo camino que un click en la grilla (`selectPlan`). Si no hay fila
// para la combinación (no debería pasar con las 18 pre-generadas), limpia
// selectedPlan — el guard existente que exige selectedPlan para avanzar de
// paso deshabilita el submit sin lógica de validación nueva.
watch(resolvedPaquetePlan, (plan) => {
  if (!paqueteMode.value) return;
  if (plan) {
    void selectPlan(plan);
  } else {
    selectedPlan.value = null;
    selectedScheduleIds.value = [];
  }
});

// 'mantener vencimiento': the difference to charge = new plan price (at the
// selected price type) − amount already paid for the current plan. Re-run
// whenever the price type changes or the keep option is (re)selected.
function recomputeKeepDiff() {
  keepDiffAmount.value = Math.max(0, getBasePrice() - keepAlreadyPaid.value);
}

function onChangeMode(mode: 'now_reset' | 'now_keep' | 'after_current') {
  changeMode.value = mode;
  if (mode === 'now_keep') {
    keepExpiryDate.value = changePlanPreviewData.value?.expiryDate ?? keepExpiryDate.value;
    recomputeKeepDiff();
  }
  if (mode === 'after_current') {
    // Re-seed al default (vencimiento actual) cada vez que se entra al modo,
    // para no arrastrar una fecha empujada de una selección de plan anterior.
    afterCurrentStartDate.value = props.currentSubEndDate ?? '';
  }
  // Reset the per-confirm cobro pre-fill so it re-seeds from the new chargeBase.
  amountReceived.value = null;
}

function onPricingOptionChange() {
  if (isKeepMode.value) {
    recomputeKeepDiff();
    return;
  }
  // En modo prorrateo, un cambio de tipo de precio recalcula el proporcional.
  if (assignForm.value.prorateToMonthEnd) {
    loadProrationPreview();
    return;
  }
  if (!assignForm.value.boardingPass && !assignForm.value.useOverride) {
    loadPricingPreview();
  }
}

function onOverrideToggle() {
  if (assignForm.value.useOverride) {
    assignForm.value.boardingPass = false;
  } else {
    assignForm.value.priceOverrideAmount = null;
    assignForm.value.priceOverrideReason = '';
    loadPricingPreview();
  }
}

function onConfirm() {
  if (!selectedPlan.value) return;

  if (props.mode === 'change') {
    const message =
      startMode.value === 'after_current'
        ? `El plan actual continua hasta ${props.currentSubEndDate ? formatDate(props.currentSubEndDate) : '—'} y el nuevo arranca el ${formatDate(afterCurrentStartDate.value)}. El nuevo plan queda programado y el pago se registra ahora. Podes cancelarlo antes de esa fecha cambiando el plan nuevamente.`
        : 'Esta accion no se puede deshacer. La suscripcion actual sera cancelada y se creara una nueva. Si queres volver al plan anterior, tendras que cambiarlo de nuevo.';
    $q.dialog({
      title: startMode.value === 'after_current' ? 'Programar cambio de plan' : 'Cambiar plan',
      message,
      cancel: { flat: true, label: 'Volver' },
      ok: {
        color: 'primary',
        label: startMode.value === 'after_current' ? 'Confirmar programacion' : 'Confirmar cambio',
      },
    }).onOk(() => executeConfirm());
  } else {
    executeConfirm();
  }
}

async function executeConfirm() {
  if (!selectedPlan.value) return;

  assigning.value = true;
  try {
    const isAfterCurrent = props.mode === 'change' && startMode.value === 'after_current';
    const payload: AssignPlanInput = {
      planId: selectedPlan.value.id,
      branchId: props.memberBranchId,
      startDate: isAfterCurrent ? afterCurrentStartDate.value : assignForm.value.startDate,
      priceTypeApplied: assignForm.value.boardingPass ? 'zero' : assignForm.value.priceTypeApplied,
      paymentMethod: assignForm.value.paymentMethod,
      scheduleIds:
        showScheduleStep.value && selectedScheduleIds.value.length > 0
          ? selectedScheduleIds.value
          : undefined,
      // Per-slot deferred starts from the picker (admin clicked the
      // event_upcoming icon on a full cell and accepted a future date).
      scheduleStartDates: (() => {
        if (!showScheduleStep.value) return undefined;
        const dates = schedulePickerRef.value?.getStartDates() ?? {};
        return Object.keys(dates).length > 0 ? dates : undefined;
      })(),
      boardingPass: isKeepMode.value ? undefined : assignForm.value.boardingPass || undefined,
      // 'mantener vencimiento': charge the difference via the override
      // mechanism (pricePaid = difference, no proration) and inherit the
      // current sub's expiry. Alta prorrateada: el precio proporcional editable
      // viaja también por priceOverrideAmount (el backend no exige razón en ese
      // modo). Si no, honra la sección de precio personalizado manual.
      priceOverrideAmount: isKeepMode.value
        ? (keepDiffAmount.value ?? undefined)
        : assignForm.value.prorateToMonthEnd
          ? (proratedPrice.value ?? undefined)
          : assignForm.value.useOverride
            ? (assignForm.value.priceOverrideAmount ?? undefined)
            : undefined,
      // OJO: la API reconoce este texto (prefijo "Cambio de plan", ver
      // `isPlanChangeSettlement` en renewal-base.ts) para saber que el precio
      // guardado es la diferencia y renovar al precio del plan. No cambiarlo.
      priceOverrideReason: isKeepMode.value
        ? 'Cambio de plan manteniendo vencimiento'
        : assignForm.value.useOverride && !assignForm.value.prorateToMonthEnd
          ? assignForm.value.priceOverrideReason || undefined
          : undefined,
      prorateToMonthEnd: assignForm.value.prorateToMonthEnd || undefined,
      endDateOverride: isKeepMode.value ? keepExpiryDate.value : undefined,
      notes: assignForm.value.notes.trim() || undefined,
      startMode: props.mode === 'change' ? startMode.value : undefined,
      // Phase 107 D-12/D-13: cobro al asignar. Si chargeBase=0 (plan gratuito)
      // se omite el campo para no crear transaction; resto envía amountReceived
      // o undefined (backend defaultea a pricePaid por backward-compat).
      // Phase 146: si se imputa un cobro suelto, el monto lo aporta el anticipo
      // (el backend usa advance.amount) — se omite amountReceived.
      amountReceived: isMiscApplied.value
        ? undefined
        : chargeBase.value === 0
          ? undefined
          : (amountReceived.value ?? undefined),
      // Phase 146 (COBRO-03/04): cobro suelto pendiente a imputar al alta.
      appliedMiscChargeId: isMiscApplied.value
        ? (selectedMiscChargeId.value ?? undefined)
        : undefined,
      // Promesa de pago y modo de pago del saldo: solo si queda deuda, rol de
      // caja y valor cargado (la decisión vive en buildDebtManagementFields).
      ...buildDebtManagementFields({
        isPartialCharge: leavesDebt.value,
        canManageDebt: canManageDebt.value,
        debtPaymentMethod: debtPaymentMethod.value,
        promisedPaymentDate: promisedPaymentDate.value,
      }),
    };

    let trialBookings: TrialBookingChange[] | undefined;
    if (props.mode === 'change') {
      await subsApi.changePlan(props.userId, payload);
    } else {
      ({ trialBookings } = await subsApi.assignPlan(props.userId, payload));
    }

    $q.notify({
      type: 'positive',
      message: isAfterCurrent
        ? 'Cambio de plan programado correctamente'
        : props.mode === 'change'
          ? 'Plan cambiado correctamente'
          : 'Plan asignado correctamente',
    });
    // SP pendiente del alumno: avisarle a gestión qué pasó con ella.
    showTrialBookingChanges($q, trialBookings);
    emit('assigned');
    emit('update:modelValue', false);
  } catch (err: unknown) {
    // Cross-country validation (400) and similar client-correctable errors
    // surface as warnings (D-17) — they stay out of Sentry — and show the
    // server's Spanish message. The dialog stays open so the admin can fix.
    const message = extractError(
      err,
      props.mode === 'change' ? 'Error cambiando plan' : 'Error asignando plan'
    );
    if (isExpectedClientError(err)) {
      log.warn('Plan assignment rejected by server', { error: message });
    } else {
      log.error('Error assigning plan', { error: message });
    }
    $q.notify({ type: 'negative', message, timeout: 5000 });
  } finally {
    assigning.value = false;
  }
}

// =========================================================================
// Dialog lifecycle
// =========================================================================

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      step.value = 1;
      selectedPlan.value = null;
      pricingPreview.value = null;
      changePlanPreviewData.value = null;
      selectedScheduleIds.value = [];
      assignForm.value = {
        priceTypeApplied: 'regular',
        startDate: new Date().toISOString().split('T')[0],
        paymentMethod: 'cash',
        boardingPass: false,
        useOverride: false,
        priceOverrideAmount: null,
        priceOverrideReason: '',
        prorateToMonthEnd: false,
        notes: '',
      };
      changeMode.value = 'now_reset';
      keepExpiryDate.value = '';
      keepDiffAmount.value = null;
      // Fase 177 + gap-fix D-11: reset del modo paquete al reabrir el
      // dialog — arranca en el catálogo normal, EXCEPTO cuando se está
      // cambiando/renovando una sub que YA es un paquete (D-11: "la
      // renovación reabre el selector de paquete"), donde arranca directo
      // en paqueteMode. Los selectores (semanas/frecuencia) siempre vuelven
      // a sus defaults — D-11 permite re-elegir valores distintos.
      paqueteMode.value = props.mode === 'change' && props.currentPlanCategory === 'paquete';
      paqueteSemanas.value = 1;
      paqueteFrecuencia.value = 1;
      // Phase 107 D-02: reset del cobro al reabrir el dialog. Se pre-llena
      // automáticamente al entrar al step Confirmar mediante el watch debajo.
      amountReceived.value = null;
      resetDebtFields();
      // Phase 146: reset + recarga de cobros sueltos pendientes del socio.
      selectedMiscChargeId.value = null;
      pendingMiscItems.value = [];
      miscAutoSelected.value = false;
      void loadPendingMisc();
      void loadCardSurchargeRule();
      void loadZeroPriceRule();
      loadPlans();
    }
  },
  // immediate covers the post-create flow in AlumnosPage where the dialog is
  // rendered with `v-if` and mounts already with modelValue=true; without
  // immediate the watch would never see that initial open and loadPlans
  // would not run, leaving the plan picker empty.
  { immediate: true }
);

// Phase 107 D-02: pre-llenar amountReceived con chargeBase la primera vez
// que el usuario entra al step Confirmar. No se sobrescribe si ya tipeó algo
// (admin que retrocedió y volvió mantiene su valor).
watch([step, chargeBase], ([newStep, base]: [number, number]) => {
  if (newStep === confirmStep.value && amountReceived.value === null) {
    amountReceived.value = base;
  }
  // Caso German Blanco: si el socio tiene EXACTAMENTE un cobro suelto pendiente
  // que entra en el precio, se pre-selecciona al llegar a Confirmar para que
  // imputarlo sea el default y cobrar de nuevo sea la acción deliberada
  // (gestión puede limpiar el selector). Una sola vez por apertura; nunca sobre
  // planes gratuitos (el selector no se muestra con chargeBase=0).
  if (
    newStep === confirmStep.value &&
    !miscAutoSelected.value &&
    props.mode !== 'change' &&
    base > 0 &&
    selectedMiscChargeId.value === null &&
    pendingMiscItems.value.length === 1
  ) {
    const only = pendingMiscItems.value[0];
    if (only && only.amount <= base) {
      selectedMiscChargeId.value = only.id;
      miscAutoSelected.value = true;
    }
  }
});

// =========================================================================
// Phase 111 REQ-2: refetch plans when the member's branch changes
// =========================================================================
//
// After the inner MemberFormDialog saves a virtual→presencial conversion,
// the parent updates `memberBranchId` and `memberBranchIsVirtual`. We need
// to re-pull the plan catalog scoped to the new branch so the previously
// hidden presencial plans appear in the list. `loadPlans` is idempotent so
// the brief race during a rapid toggle is benign (T-111-28 — accepted).

watch(
  () => props.memberBranchId,
  (newId, oldId) => {
    if (newId !== oldId) loadPlans();
  }
);

async function onMemberEdited() {
  // MemberFormDialog emit('saved') runs AFTER the API update, but the parent
  // still needs to refetch the member profile to surface new branch info via
  // props — se lo pedimos explícitamente ('member-edited'): sin esto el padre
  // nunca se entera del cambio de sede hecho DESDE este diálogo y
  // memberBranchIsVirtual queda desactualizado hasta un refresh de la página.
  // The watcher above kicks in once the parent re-binds; this handler
  // is a defensive secondary trigger in case the parent doesn't re-fetch
  // synchronously.
  emit('member-edited');
  await loadPlans();
}
</script>
