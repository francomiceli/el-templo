<template>
  <q-dialog :model-value="show" persistent @update:model-value="$emit('update:show', $event)">
    <!-- Flechas a los costados (pedido de recepción, 2026-12-11): horario anterior y
         siguiente de la misma sede y semana, sin cerrar el modal; apagadas en las puntas.
         Van como hermanas de la tarjeta: el contenedor del q-dialog ya las centra en fila. -->
    <q-btn
      round
      dense
      unelevated
      size="sm"
      icon="chevron_left"
      class="slot-dialog-nav__arrow slot-dialog-nav__arrow--prev"
      aria-label="Horario anterior"
      :disable="!prevSlot"
      @click="prevSlot && $emit('navigate', prevSlot)"
    >
      <q-tooltip v-if="prevSlot">{{ prevSlot.label }}</q-tooltip>
    </q-btn>
    <q-card style="width: 500px; max-width: 95vw">
      <!-- Salida siempre visible: en mobile el "Cerrar" de abajo puede quedar inalcanzable -->
      <q-btn
        flat
        dense
        round
        icon="close"
        color="grey-7"
        class="slot-dialog__close"
        aria-label="Cerrar"
        @click="$emit('update:show', false)"
      />
      <!-- Header -->
      <q-card-section class="slot-dialog__header">
        <div class="slot-header">
          <template v-if="!editingActivity">
            <div class="slot-header__title">
              <span class="text-h6">{{ headerActivityName }}</span>
              <q-btn
                v-if="canEditActivity"
                flat
                dense
                round
                icon="edit"
                size="sm"
                color="primary"
                @click="startEditActivity"
              >
                <q-tooltip>Cambiar actividad</q-tooltip>
              </q-btn>
            </div>
            <template v-if="!editingTime">
              <div class="text-subtitle2 text-grey-7 row items-center no-wrap q-gutter-xs">
                <span>{{ headerDayLabel }} {{ headerDateLabel }} · {{ headerStartTime }}</span>
                <q-btn
                  v-if="canEditTime"
                  flat
                  dense
                  round
                  icon="edit"
                  size="xs"
                  color="primary"
                  @click="startEditTime"
                >
                  <q-tooltip>Cambiar hora</q-tooltip>
                </q-btn>
              </div>
            </template>
            <template v-else>
              <div class="row items-center no-wrap q-gutter-xs q-mt-xs">
                <q-input
                  v-model="editTimeStart"
                  label="Inicio (HH:MM)"
                  mask="##:##"
                  dense
                  outlined
                  class="col"
                />
                <q-input
                  v-model="editTimeEnd"
                  label="Fin (HH:MM)"
                  mask="##:##"
                  dense
                  outlined
                  class="col"
                />
                <q-btn
                  flat
                  dense
                  round
                  icon="check"
                  color="positive"
                  size="sm"
                  :loading="savingTime"
                  :disable="!canSaveTime"
                  @click="saveTimeChange"
                >
                  <q-tooltip>Guardar</q-tooltip>
                </q-btn>
                <q-btn
                  flat
                  dense
                  round
                  icon="close"
                  color="grey-7"
                  size="sm"
                  @click="editingTime = false"
                >
                  <q-tooltip>Cancelar</q-tooltip>
                </q-btn>
              </div>
              <div class="text-caption text-grey-7 q-mt-xs">Solo si no hay reservas futuras.</div>
            </template>
          </template>
          <template v-else>
            <div class="row items-center no-wrap q-gutter-xs">
              <q-select
                v-model="selectedActivityId"
                :options="activityOptions"
                option-value="id"
                option-label="name"
                emit-value
                map-options
                dense
                outlined
                class="col"
              />
              <q-btn
                flat
                dense
                round
                icon="check"
                color="positive"
                size="sm"
                :loading="savingActivity"
                :disable="
                  !selectedActivityId || selectedActivityId === slotDetail?.schedule.activityId
                "
                @click="saveActivityChange"
              >
                <q-tooltip>Guardar</q-tooltip>
              </q-btn>
              <q-btn
                flat
                dense
                round
                icon="close"
                color="grey-7"
                size="sm"
                @click="editingActivity = false"
              >
                <q-tooltip>Cancelar</q-tooltip>
              </q-btn>
            </div>
          </template>
        </div>
        <div class="row items-center no-wrap q-mt-xs">
          <div class="text-caption text-grey-7">
            {{ summaryText }}
          </div>
          <q-space />
          <q-btn
            v-if="showBulletsToggle"
            flat
            dense
            no-caps
            size="sm"
            color="primary"
            :icon="bulletsToggleIcon(hideBullets)"
            :label="bulletsToggleLabel(hideBullets)"
            :loading="savingBullets"
            @click="onToggleBullets"
          />
        </div>
        <!-- Profe propio del horario (yoga Moreno): pisa al profe del turno del
             roster solo para este horario. Edición solo owner (server-side 403). -->
        <div v-if="slotDetail" class="q-mt-xs">
          <div v-if="!editingCoach" class="text-caption text-grey-7 row items-center no-wrap">
            <span>Profe del horario: {{ coachDisplayName }}</span>
            <q-btn
              v-if="canEditCoach"
              flat
              dense
              round
              icon="edit"
              size="xs"
              color="primary"
              class="q-ml-xs"
              @click="startEditCoach"
            >
              <q-tooltip>Cambiar profe del horario</q-tooltip>
            </q-btn>
          </div>
          <div v-else class="row items-center no-wrap q-gutter-xs">
            <q-select
              v-model="selectedCoachId"
              :options="coachOptions"
              option-value="id"
              option-label="label"
              emit-value
              map-options
              label="Profe del horario"
              dense
              outlined
              class="col"
            />
            <q-btn
              flat
              dense
              round
              icon="check"
              color="positive"
              size="sm"
              :loading="savingCoach"
              :disable="selectedCoachId === (slotDetail.schedule.coachUserId ?? null)"
              @click="saveCoachChange"
            >
              <q-tooltip>Guardar</q-tooltip>
            </q-btn>
            <q-btn
              flat
              dense
              round
              icon="close"
              color="grey-7"
              size="sm"
              @click="editingCoach = false"
            >
              <q-tooltip>Cancelar</q-tooltip>
            </q-btn>
          </div>
        </div>
        <q-banner v-if="isSlotDeleted" class="bg-grey-3 text-grey-9 q-mt-sm" rounded dense>
          <template #avatar>
            <q-icon name="delete" color="grey-8" />
          </template>
          <div class="text-weight-medium">Horario eliminado desde el {{ deletedFromLabel }}</div>
          <div class="text-caption">
            Desde esa fecha ya no aparece en la grilla. Antes solo se ve en las fechas que tuvieron
            alumnos. No se puede reactivar: si la clase vuelve, creá un horario nuevo.
          </div>
        </q-banner>
        <q-banner v-else-if="isSlotInactive" class="bg-red-1 text-red-9 q-mt-sm" rounded dense>
          <template #avatar>
            <q-icon name="block" color="negative" />
          </template>
          <div class="text-weight-medium">Clase cancelada (todas las semanas)</div>
          <div v-if="slotInactiveReason" class="text-caption">
            Motivo (lo verán los alumnos al intentar reservar): "{{ slotInactiveReason }}"
          </div>
          <div v-else class="text-caption">
            Sin motivo registrado — los alumnos verán el mensaje genérico.
          </div>
        </q-banner>
        <q-banner
          v-else-if="isCancelledForDate"
          class="bg-orange-1 text-orange-10 q-mt-sm"
          rounded
          dense
        >
          <template #avatar>
            <q-icon name="event_busy" color="warning" />
          </template>
          <div class="text-weight-medium">
            Clase cancelada solo para esta fecha ({{ headerDayLabel }} {{ headerDateLabel }})
          </div>
          <div v-if="exceptionReason" class="text-caption">
            Motivo (lo verán los alumnos al intentar reservar): "{{ exceptionReason }}"
          </div>
          <div class="text-caption">Las demás semanas del horario siguen activas.</div>
        </q-banner>
      </q-card-section>

      <q-separator />

      <!-- Members list (attendance for today/past; bookings for future) -->
      <q-card-section class="q-px-none q-py-sm" style="max-height: 400px; overflow-y: auto">
        <q-list separator>
          <q-item v-if="loading" class="flex flex-center q-pa-lg">
            <q-spinner-dots size="30px" color="primary" />
          </q-item>

          <!-- Future: bookings view -->
          <template v-else-if="!isPastOrToday">
            <!-- Inactive slot: list bookings cancelled by the deactivation
                 so the admin sees who will get their reservation back when
                 they click "Reactivar clase". -->
            <template
              v-if="
                !isSlotDeleted &&
                (isSlotInactive || isCancelledForDate) &&
                pendingRestorationBookings.length > 0
              "
            >
              <q-item-label header class="text-negative">
                Se restaurarán al reactivar ({{ pendingRestorationBookings.length }})
              </q-item-label>
              <q-item v-for="booking in pendingRestorationBookings" :key="booking.id">
                <q-item-section>
                  <q-item-label
                    :class="{ 'member-name-link': !isVisitorBooking(booking) }"
                    @click="onMemberNameClick(booking)"
                    >{{ booking.memberName }}</q-item-label
                  >
                  <q-item-label
                    v-if="
                      isVisitorBooking(booking) || isWellhubBooking(booking) || booking.invitation
                    "
                    caption
                  >
                    <q-badge
                      v-if="isVisitorBooking(booking)"
                      color="warning"
                      :label="`Visita · ${booking.memberBranchName}`"
                    />
                    <q-badge
                      v-if="isWellhubBooking(booking)"
                      :color="WELLHUB_COLOR"
                      :label="WELLHUB_LABEL"
                      :class="{ 'q-ml-xs': isVisitorBooking(booking) }"
                    />
                    <InvitationTag
                      :invitation="booking.invitation"
                      :class="{ 'q-ml-xs': isVisitorBooking(booking) || isWellhubBooking(booking) }"
                    />
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <q-badge color="grey-6" label="Cancelada" />
                </q-item-section>
              </q-item>
            </template>

            <q-item
              v-if="
                !isSlotInactive &&
                !isCancelledForDate &&
                activeBookings.length === 0 &&
                waitlistBookings.length === 0
              "
            >
              <q-item-section class="text-grey-5 text-italic text-center">
                Sin reservas para este horario
              </q-item-section>
            </q-item>
            <q-item
              v-if="
                (isSlotInactive || isCancelledForDate) && pendingRestorationBookings.length === 0
              "
            >
              <q-item-section class="text-grey-5 text-italic text-center">
                No hay reservas que restaurar.
              </q-item-section>
            </q-item>

            <!-- Reservas activas por grupo de accionables (D-03); "El resto" al final. Una sola
                 plantilla de fila para reservas comunes y de prueba. -->
            <AccionableGroup
              v-for="block in futureBlocks"
              :key="block.key"
              :block-key="block.key"
              :title="block.title"
              :count="block.rows.length"
              :context="block.context"
              :bullets="block.bullets"
              :hide-bullets="hideBullets"
            >
              <q-item
                v-for="{ row: booking, detail } in block.rows"
                :key="rosterRowKey(block.key, booking.memberId, booking.id)"
              >
                <q-item-section avatar class="roster-avatar-col">
                  <RosterAvatar :photo-url="booking.photoUrl" :name="booking.memberName" />
                </q-item-section>
                <q-item-section>
                  <q-item-label
                    :class="{ 'member-name-link': !isVisitorBooking(booking) }"
                    @click="onMemberNameClick(booking)"
                    >{{ booking.memberName }}</q-item-label
                  >
                  <q-item-label v-if="detail" caption class="accionable-detail">
                    {{ detail }}
                  </q-item-label>
                  <q-item-label caption>
                    <MemberTags
                      :segment="booking.segment"
                      :hide-segment="isInGroup(slotDetail?.accionables, 'nuevo', booking.memberId)"
                      :end-date="booking.endDate"
                      :timezone="branchTimezone"
                    />
                    <RosterAura :aura="booking.aura" class="q-ml-xs" />
                    <q-badge
                      v-if="isVisitorBooking(booking)"
                      color="warning"
                      :label="`Visita · ${booking.memberBranchName}`"
                      class="q-ml-xs"
                    />
                    <q-badge
                      v-if="isWellhubBooking(booking)"
                      :color="WELLHUB_COLOR"
                      :label="WELLHUB_LABEL"
                      class="q-ml-xs"
                    />
                    <InvitationTag :invitation="booking.invitation" class="q-ml-xs" />
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <div class="row items-center q-gutter-xs">
                    <q-badge
                      :color="getBookingStatusColor(booking.status)"
                      :label="getBookingStatusLabel(booking.status)"
                    />
                    <span>
                      <q-btn
                        flat
                        dense
                        round
                        icon="delete"
                        color="negative"
                        size="sm"
                        :disable="isWellhubBooking(booking)"
                        @click="onRemoveBooking(booking.id)"
                      >
                        <q-tooltip v-if="!isWellhubBooking(booking)">Eliminar reserva</q-tooltip>
                      </q-btn>
                      <q-tooltip v-if="isWellhubBooking(booking)">{{
                        WELLHUB_MANAGED_TOOLTIP
                      }}</q-tooltip>
                    </span>
                  </div>
                </q-item-section>
              </q-item>
            </AccionableGroup>

            <!-- Lista de Espera -->
            <template v-if="waitlistBookings.length > 0">
              <q-item-label header> Lista de Espera ({{ waitlistBookings.length }}) </q-item-label>
              <q-item v-for="booking in waitlistBookings" :key="booking.id">
                <q-item-section avatar class="roster-avatar-col">
                  <RosterAvatar :photo-url="booking.photoUrl" :name="booking.memberName" />
                </q-item-section>
                <q-item-section>
                  <q-item-label
                    :class="{ 'member-name-link': !isVisitorBooking(booking) }"
                    @click="onMemberNameClick(booking)"
                    >{{ booking.memberName }}</q-item-label
                  >
                  <q-item-label v-if="booking.waitlistPosition" caption>
                    Posición {{ booking.waitlistPosition }}
                  </q-item-label>
                  <q-item-label caption>
                    <MemberTags
                      :segment="booking.segment"
                      :hide-segment="isInGroup(slotDetail?.accionables, 'nuevo', booking.memberId)"
                      :end-date="booking.endDate"
                      :timezone="branchTimezone"
                    />
                    <RosterAura :aura="booking.aura" class="q-ml-xs" />
                    <q-badge
                      v-if="isVisitorBooking(booking)"
                      color="warning"
                      :label="`Visita · ${booking.memberBranchName}`"
                      class="q-ml-xs"
                    />
                    <q-badge
                      v-if="isWellhubBooking(booking)"
                      :color="WELLHUB_COLOR"
                      :label="WELLHUB_LABEL"
                      class="q-ml-xs"
                    />
                    <InvitationTag :invitation="booking.invitation" class="q-ml-xs" />
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <div class="row items-center q-gutter-xs">
                    <q-badge
                      :color="getBookingStatusColor(booking.status)"
                      :label="getBookingStatusLabel(booking.status)"
                    />
                    <span>
                      <q-btn
                        flat
                        dense
                        round
                        icon="delete"
                        color="negative"
                        size="sm"
                        :disable="isWellhubBooking(booking)"
                        @click="onRemoveBooking(booking.id)"
                      >
                        <q-tooltip v-if="!isWellhubBooking(booking)">Eliminar reserva</q-tooltip>
                      </q-btn>
                      <q-tooltip v-if="isWellhubBooking(booking)">{{
                        WELLHUB_MANAGED_TOOLTIP
                      }}</q-tooltip>
                    </span>
                  </div>
                </q-item-section>
              </q-item>
            </template>
          </template>

          <!-- Today/past: attendance view -->
          <template v-else>
            <q-item v-if="attendanceList.length === 0">
              <q-item-section class="text-grey-5 text-italic text-center">
                Sin registros para este horario
              </q-item-section>
            </q-item>
            <AccionableGroup
              v-for="block in todayDisplayBlocks"
              :key="block.key"
              :block-key="blockStyleKey(block.key)"
              :title="block.title"
              :count="block.rows.length"
              :context="block.context"
              :bullets="block.bullets"
              :hide-bullets="hideBullets"
            >
              <q-item
                v-for="{ row: member, detail } in block.rows"
                :key="
                  rosterRowKey(
                    blockStyleKey(block.key),
                    member.memberId,
                    member.bookingId ?? 'walk'
                  )
                "
                :class="member.attendanceId ? 'bg-green-1' : ''"
              >
                <q-item-section avatar>
                  <RosterAvatar
                    :photo-url="member.photoUrl"
                    :name="member.memberName"
                    :attended="Boolean(member.attendanceId)"
                  />
                </q-item-section>
                <q-item-section>
                  <q-item-label>
                    <span class="member-name-link" @click="goToMember(member.memberId)">{{
                      member.memberName
                    }}</span>
                    <q-badge
                      v-if="isWaitlistMember(member)"
                      color="deep-purple-7"
                      :label="waitlistBadgeLabel(waitlistPositionOf(member))"
                      class="q-ml-xs"
                    >
                      <q-tooltip>Lista de espera: todavía no tiene lugar en la clase</q-tooltip>
                    </q-badge>
                    <q-badge
                      v-if="member.isWellhub"
                      :color="WELLHUB_COLOR"
                      :label="WELLHUB_LABEL"
                      class="q-ml-xs"
                    />
                    <InvitationTag :invitation="member.invitation" class="q-ml-xs" />
                    <MemberTags
                      :segment="member.segment"
                      :hide-segment="isInGroup(attendanceAccionables, 'nuevo', member.memberId)"
                      :end-date="member.endDate"
                      :timezone="branchTimezone"
                      class="q-ml-xs"
                    />
                    <RosterAura :aura="member.aura" class="q-ml-xs" />
                  </q-item-label>
                  <q-item-label v-if="detail" caption class="accionable-detail">
                    {{ detail }}
                  </q-item-label>
                  <q-item-label caption>
                    <template v-if="member.attendanceId && member.checkedInAt">
                      {{ formatTime(member.checkedInAt) }}
                    </template>
                    <template v-else-if="!member.bookingId">
                      <span class="text-grey-5">(sin reserva)</span>
                    </template>
                    <template v-else-if="isWaitlistMember(member)">
                      <span class="text-warning">{{ waitlistCaption(member) }}</span>
                    </template>
                    <template v-else>
                      <span class="text-grey-5">Reservado</span>
                    </template>
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <div class="row items-center q-gutter-xs">
                    <q-btn
                      v-if="!member.attendanceId"
                      flat
                      dense
                      round
                      icon="how_to_reg"
                      color="primary"
                      size="sm"
                      @click="quickCheckIn(member)"
                    >
                      <q-tooltip>Marcar asistencia</q-tooltip>
                    </q-btn>
                    <span v-if="isToday && member.bookingId && !member.attendanceId">
                      <q-btn
                        flat
                        dense
                        round
                        icon="delete"
                        color="negative"
                        size="sm"
                        :disable="member.isWellhub"
                        @click="onRemoveBooking(member.bookingId)"
                      >
                        <q-tooltip v-if="!member.isWellhub">Cancelar reserva</q-tooltip>
                      </q-btn>
                      <q-tooltip v-if="member.isWellhub">{{ WELLHUB_MANAGED_TOOLTIP }}</q-tooltip>
                    </span>
                    <AttendanceGiftAction
                      :enabled="giftUiEnabled"
                      :attendance-id="member.attendanceId"
                      :gift="member.gift"
                      :member-name="member.memberName"
                      :disabled-note="giftDisabledNote"
                      @give="openGift(member)"
                    />
                    <span v-if="member.attendanceId">
                      <q-btn
                        flat
                        dense
                        round
                        icon="close"
                        color="negative"
                        size="sm"
                        :disable="member.source === 'wellhub'"
                        @click="confirmRemoveCheckIn(member)"
                      >
                        <q-tooltip v-if="member.source !== 'wellhub'"
                          >Eliminar asistencia</q-tooltip
                        >
                      </q-btn>
                      <q-tooltip v-if="member.source === 'wellhub'">{{
                        WELLHUB_VALIDATED_TOOLTIP
                      }}</q-tooltip>
                    </span>
                  </div>
                </q-item-section>
              </q-item>
            </AccionableGroup>
          </template>
        </q-list>
      </q-card-section>

      <q-separator />

      <!-- Add member section -->
      <q-card-section>
        <!-- Mode toggle: today supports both; past = checkin only; future = reserve only -->
        <q-btn-toggle
          v-if="isToday"
          v-model="addMode"
          toggle-color="primary"
          spread
          no-caps
          class="q-mb-sm"
          :options="[
            { label: 'Marcar asistencia', value: 'checkin' },
            { label: 'Reservar turno', value: 'reserve' },
          ]"
        />
        <div class="text-subtitle2 q-mb-sm">{{ addSectionLabel }}</div>
        <!-- Visitantes de otra sede (feat/admin-sede-visitantes, Franco
             2026-09-26): flag EXPLÍCITO — el buscador NO cruza de sede por
             default, hay que prender este toggle a propósito. Solo visible
             para admin_sede; para el resto de los roles el comportamiento no
             cambia (siempre buscaron sin filtro de sede). -->
        <q-toggle
          v-if="isAdminSede"
          v-model="searchOtherBranches"
          label="Buscar en otras sedes (visitante)"
          color="primary"
          dense
          class="q-mb-xs"
        />
        <q-select
          v-model="slotAddMember"
          :options="memberSearchResults"
          option-value="id"
          option-label="displayLabel"
          label="Buscar alumno (nombre o DNI)"
          dense
          outlined
          use-input
          clearable
          input-debounce="300"
          :loading="searchingMembers"
          @filter="onMemberSearch"
        >
          <template #no-option>
            <q-item>
              <q-item-section class="text-grey-5 text-italic">
                {{
                  searchOtherBranches && memberSearchQuery.trim().length < 3
                    ? 'Escribí el DNI completo o al menos 3 letras del nombre'
                    : memberSearchQuery
                      ? 'Sin resultados'
                      : 'Escribe para buscar'
                }}
              </q-item-section>
            </q-item>
          </template>
          <template #option="scope">
            <q-item v-bind="scope.itemProps">
              <q-item-section>
                <q-item-label>{{ scope.opt.displayLabel }}</q-item-label>
              </q-item-section>
              <q-item-section v-if="scope.opt.isOtherBranch" side>
                <q-badge color="warning" :label="`Visita · ${scope.opt.branchName}`" />
              </q-item-section>
            </q-item>
          </template>
          <template #after>
            <q-btn
              round
              dense
              flat
              :icon="submitIcon"
              color="primary"
              :disable="!slotAddMember"
              :loading="submitting"
              @click="onSubmitAdd"
            />
          </template>
        </q-select>
        <q-input
          v-if="effectiveMode === 'checkin' && slotAddMember"
          v-model="checkInReason"
          label="Razon (opcional)"
          dense
          outlined
          class="q-mt-sm"
        />

        <!-- Inline trial registration (today or future; hidden on past dates) -->
        <q-expansion-item
          v-if="canRegisterTrial"
          v-model="trialFormOpen"
          label="Agregar sesión de prueba"
          header-class="text-subtitle2 q-mt-md q-px-none"
          dense
          :disable="!slotDetail"
        >
          <div class="q-mt-sm">
            <div v-if="loadingEligibles" class="flex flex-center q-pa-md">
              <q-spinner-dots size="24px" color="primary" />
            </div>
            <template v-else>
              <!-- Picker for existing prueba alumnos that haven't used their
                   SP yet. Gated on the FULL list (eligibleTrialsAll), not the
                   filtered view: otherwise typing a query that matches nobody
                   collapses eligibleTrials to 0 and unmounts the input
                   mid-search ("se me va el renglón"). With the full list as the
                   gate, the input stays put and the #no-option slot renders
                   "Sin resultados". The empty-branch case (no eligible trials
                   at all) still falls through to "Crear nuevo" below. -->
              <template v-if="eligibleTrialsAll.length > 0">
                <q-select
                  v-model="selectedTrialUser"
                  :options="eligibleTrials"
                  option-value="id"
                  option-label="displayLabel"
                  label="Buscar alumno en prueba"
                  dense
                  outlined
                  use-input
                  clearable
                  input-debounce="0"
                  :input-class="'text-body2'"
                  @filter="filterEligibleTrials"
                >
                  <template #no-option>
                    <q-item>
                      <q-item-section class="text-grey-5 text-italic">
                        Sin resultados
                      </q-item-section>
                    </q-item>
                  </template>
                </q-select>
                <div class="row justify-end q-gutter-sm q-mt-sm">
                  <q-btn
                    flat
                    label="Cancelar"
                    color="grey-7"
                    :disable="bookingTrial"
                    @click="trialFormOpen = false"
                  />
                  <q-btn
                    unelevated
                    label="Reservar"
                    color="primary"
                    :loading="bookingTrial"
                    :disable="!selectedTrialUser"
                    @click="onBookTrial"
                  />
                </div>
                <q-separator class="q-my-md" />
              </template>

              <!-- Soft-register entry point: persona se presenta a la puerta,
                   admin crea alumno en prueba + reserva en este slot en una
                   sola acción. No redirect — happens inside the dialog. -->
              <q-btn
                color="warning"
                icon="fact_check"
                label="Crear nuevo en prueba"
                no-caps
                unelevated
                class="full-width"
                :disable="bookingTrial"
                @click="onOpenCreateTrialMember"
              />
              <div class="text-caption text-grey-7 q-mt-xs">
                Solo nombre, apellido y teléfono — se reserva automáticamente en este horario.
              </div>
            </template>
          </div>
        </q-expansion-item>

        <!-- Soft-register dialog. branchId is locked to this slot's sede so
             the receptionist can't accidentally create a lead in another
             sede that would then fail the branch-coherence check at book
             time. On @created we chain straight into bookTrial. -->
        <TrialMemberFormDialog
          v-model="createTrialMemberOpen"
          :branches="trialDialogBranches"
          :default-branch-id="slotDetail?.schedule.branchId ?? null"
          :lock-branch="true"
          @created="onTrialMemberCreated"
        />

        <!-- Regalo de Aura del profe (fase 215): una sola ventana para todas las filas. -->
        <CoachGiftDialog
          v-if="giftTarget && coachGiftAmount !== null"
          v-model="giftDialogOpen"
          :member-name="giftTarget.memberName"
          :first-name="firstNameOf(giftTarget.memberName)"
          :attendance-id="giftTarget.attendanceId"
          :amount="coachGiftAmount"
          :gifts-in-session="coachGiftsInSession ?? 0"
          :warn-after="coachGiftWarnAfter"
          @given="onGiftGiven"
          @already-given="onGiftAlreadyGiven"
          @stale="onGiftStale"
        />
      </q-card-section>

      <q-card-actions align="right">
        <q-btn
          v-if="slotDetail && !isSlotInactive && !isCancelledForDate"
          flat
          label="Cancelar clase"
          color="negative"
          icon="block"
          :loading="togglingSlot"
          @click="openDeactivateDialog"
        />
        <q-btn
          v-if="isSlotInactive && !isSlotDeleted"
          flat
          label="Reactivar clase"
          color="positive"
          icon="check_circle"
          :loading="togglingSlot"
          @click="applyReactivate"
        />
        <q-btn
          v-if="!isSlotInactive && isCancelledForDate"
          flat
          label="Restaurar esta fecha"
          color="positive"
          icon="event_available"
          :loading="togglingSlot"
          @click="applyRestoreDate"
        />
        <q-btn flat label="Cerrar" color="grey-7" @click="$emit('update:show', false)" />
      </q-card-actions>
    </q-card>
    <q-btn
      round
      dense
      unelevated
      size="sm"
      icon="chevron_right"
      class="slot-dialog-nav__arrow slot-dialog-nav__arrow--next"
      aria-label="Horario siguiente"
      :disable="!nextSlot"
      @click="nextSlot && $emit('navigate', nextSlot)"
    >
      <q-tooltip v-if="nextSlot">{{ nextSlot.label }}</q-tooltip>
    </q-btn>

    <!-- Cancel-class dialog -->
    <q-dialog v-model="deactivateDialogOpen" persistent>
      <q-card style="min-width: 360px; max-width: 95vw">
        <q-card-section>
          <div class="text-h6">Cancelar clase</div>
          <div class="text-caption text-grey-7 q-mt-xs">
            {{
              deactivateScope === 'date'
                ? `Se cancela únicamente la clase del ${headerDayLabel.toLowerCase()} ${headerDateLabel}. Las demás semanas siguen activas.`
                : 'Se desactiva el horario completo: la clase deja de dictarse TODAS las semanas hasta que se reactive.'
            }}
            Las reservas afectadas se cancelan automáticamente y los alumnos verán el motivo al
            intentar reservar.
          </div>
        </q-card-section>
        <q-card-section class="q-pt-none">
          <q-option-group
            v-model="deactivateScope"
            :options="[
              { label: `Solo esta fecha (${headerDayLabel} ${headerDateLabel})`, value: 'date' },
              { label: 'Todas las semanas (desactiva el horario)', value: 'all' },
            ]"
            type="radio"
            class="q-mb-sm"
          />
          <q-input
            v-model="deactivateReason"
            label="Motivo (lo verán los alumnos al intentar reservar)"
            type="textarea"
            rows="2"
            maxlength="255"
            counter
            outlined
            autofocus
            hint="Ej: Sede inundada, reabrimos el viernes."
          />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn
            flat
            label="Volver"
            color="grey-7"
            :disable="togglingSlot"
            @click="deactivateDialogOpen = false"
          />
          <q-btn
            unelevated
            label="Cancelar clase"
            color="negative"
            :loading="togglingSlot"
            @click="applyDeactivate"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useQuasar } from 'quasar';
import { createLogger } from 'src/utils/logger';
import { useSchedulingApi } from 'src/composables/useSchedulingApi';
import { useAttendanceApi } from 'src/composables/useAttendanceApi';
import { useRatingsApi } from 'src/composables/useRatingsApi';
import type { CoachOption } from 'src/composables/useRatingsApi';
import { useMembersApi } from 'src/composables/useMembersApi';
import { useAccionablesApi } from 'src/composables/useAccionablesApi';
import { extractError, isExpectedClientError } from 'src/utils/extract-error';
import TrialMemberFormDialog from 'src/components/TrialMemberFormDialog.vue';
import MemberTags from 'src/components/scheduling/MemberTags.vue';
import RosterAura from 'src/components/scheduling/RosterAura.vue';
import RosterAvatar from 'src/components/scheduling/RosterAvatar.vue';
import InvitationTag from 'src/components/scheduling/InvitationTag.vue';
import AccionableGroup from 'src/components/scheduling/AccionableGroup.vue';
import AttendanceGiftAction from 'src/components/scheduling/AttendanceGiftAction.vue';
import CoachGiftDialog from 'src/components/CoachGiftDialog.vue';
import type { GiftReasonCode } from 'src/config/gift-reasons';
import { TEMPLO_ENABLED } from 'src/config/templo-config';
import { coachGiftDisabledNote, firstNameOf } from 'src/utils/coach-gift-view';
import type { BranchOption, MemberProfile } from 'src/types/member';
import type {
  SlotDetailView,
  BookingStatus,
  DayOfWeek,
  ActivityRecord,
} from 'src/types/scheduling';
import { DAY_LABELS, BOOKING_STATUS_LABELS, BOOKING_STATUS_COLORS } from 'src/types/scheduling';
import type { SlotAttendanceItem } from 'src/types/attendance';
import type { AccionablesView } from 'src/types/accionables';
import {
  buildRosterBlocks,
  bulletsToggleIcon,
  bulletsToggleLabel,
  hasActionableGroups,
  isInGroup,
  rosterRowKey,
  type RosterBlock,
  type RosterBlockKey,
} from 'src/utils/accionables-view';
import { WELLHUB_COLOR, WELLHUB_LABEL } from 'src/utils/wellhub-label';
import { todayInTz } from 'src/utils/tz';
import type { NavigableSlot } from 'src/utils/slot-navigation';
import { formatDate } from 'src/utils/format-date';
import { waitlistBadgeLabel, waitlistCheckInMessage } from 'src/utils/waitlist-attendance';
import { useAuthStore } from 'src/stores/useAuthStore';
import { isBranchScopedRole } from 'src/utils/branch-scope';

const log = createLogger('SlotDetailDialog');
const $q = useQuasar();
const router = useRouter();
const schedulingApi = useSchedulingApi();
const attendanceApi = useAttendanceApi();
const membersApi = useMembersApi();
const ratingsApi = useRatingsApi();
const authStore = useAuthStore();

// Visitantes de otra sede (feat/admin-sede-visitantes, 2026-09-26): único
// punto de decisión de rol para este componente — ver utils/branch-scope.ts.
const isAdminSede = computed(() => isBranchScopedRole(authStore.user?.role));

// ─── Props & Emits ──────────────────────────────────────────────────────────

const props = withDefaults(
  defineProps<{
    show: boolean;
    scheduleId: number | null;
    date: string;
    /**
     * IANA timezone of the branch owning this slot. Controls whether the
     * dialog treats the slot as "today / past" for check-in vs. reservation
     * mode. Defaults to AR so existing callsites keep working.
     */
    branchTimezone?: string;
    /** Horario anterior de la semana en la grilla; null = no hay (flecha apagada). */
    prevSlot?: NavigableSlot | null;
    /** Horario siguiente de la semana en la grilla; null = no hay (flecha apagada). */
    nextSlot?: NavigableSlot | null;
  }>(),
  { branchTimezone: 'America/Argentina/Buenos_Aires', prevSlot: null, nextSlot: null }
);

const emit = defineEmits<{
  'update:show': [value: boolean];
  'bookings-changed': [];
  /** Pide pasar a otro horario: la página cambia `scheduleId` y `date`. */
  navigate: [target: NavigableSlot];
}>();

// ─── State ──────────────────────────────────────────────────────────────────

const slotDetail = ref<SlotDetailView | null>(null);
const attendanceList = ref<SlotAttendanceItem[]>([]);
/** Grupos de accionables de la vista de hoy o pasada (los arma la API según el rol; fase 222). */
const attendanceAccionables = ref<AccionablesView | null>(null);
/** Valor del regalo del profe; `null` si quien mira no puede dar Aura en esta clase. */
const coachGiftAmount = ref<number | null>(null);
/** Umbral del aviso "Muchos regalos en esta sesión"; `null` = sin aviso (fase 218, D-12). */
const coachGiftWarnAfter = ref<number | null>(null);
/** Regalos vigentes que lleva quien mira en esta sesión; `null` si no regala como profe. */
const coachGiftsInSession = ref<number | null>(null);
const loadingSlotDetail = ref(false);
const loadingAttendance = ref(false);
const loading = computed(() => loadingSlotDetail.value || loadingAttendance.value);

// Add-member form
interface MemberSearchOption {
  id: number;
  displayLabel: string;
  isOtherBranch: boolean;
  branchName: string | null;
}
const slotAddMember = ref<MemberSearchOption | null>(null);
const memberSearchResults = ref<MemberSearchOption[]>([]);
const searchingMembers = ref(false);
const memberSearchQuery = ref('');
// Toggle EXPLÍCITO del picker cross-sede (feat/admin-sede-visitantes) — se
// resetea a false cada vez que se abre el diálogo (watch de props.show).
const searchOtherBranches = ref(false);
const checkInReason = ref('');
const submitting = ref(false);
const addMode = ref<'checkin' | 'reserve'>('checkin');

// Inline trial booking — picks an existing prueba user (created via /alumnos)
// and attaches a trial booking to this slot.
type EligibleTrial = {
  id: number;
  firstName: string;
  lastName: string;
  phone: string | null;
  dni: string | null;
  displayLabel: string;
};
const trialFormOpen = ref(false);
const loadingEligibles = ref(false);
const bookingTrial = ref(false);
const eligibleTrialsAll = ref<EligibleTrial[]>([]);
const eligibleTrials = ref<EligibleTrial[]>([]);
const selectedTrialUser = ref<EligibleTrial | null>(null);

// Activity edit
const editingActivity = ref(false);
const selectedActivityId = ref<number | null>(null);
const availableActivities = ref<ActivityRecord[]>([]);
const savingActivity = ref(false);

// Coach edit (profe por horario, 2026-09-29): NULL = hereda el profe del turno.
const editingCoach = ref(false);
const selectedCoachId = ref<number | null>(null);
const savingCoach = ref(false);
const coaches = ref<CoachOption[]>([]);
const coachesBranchId = ref<number | null>(null);

// Time edit (feedback profes 2026-09): Open Gym tenía sede/actividad
// editables in-place pero no la hora — el único camino era desactivar y
// crear un horario nuevo. Bloqueado server-side con 409 si hay reservas
// futuras (SchedulingService.updateScheduleTime).
const editingTime = ref(false);
const editTimeStart = ref('');
const editTimeEnd = ref('');
const savingTime = ref(false);

// Slot deactivation (closure). Scope 'date' cancels only this occurrence
// (schedule_exceptions); 'all' deactivates the recurring template.
const deactivateDialogOpen = ref(false);
const deactivateReason = ref('');
const deactivateScope = ref<'date' | 'all'>('date');
const togglingSlot = ref(false);

// ─── Computed ───────────────────────────────────────────────────────────────

const todayIso = () => todayInTz(props.branchTimezone);

const isPastOrToday = computed(() => props.date <= todayIso());
const isToday = computed(() => props.date === todayIso());

// Trial registration is for today or future slots only — past dates cannot
// register a new trial (the class already happened).
const canRegisterTrial = computed(() => !isPastOrToday.value || isToday.value);

const activeBookings = computed(() => {
  if (!slotDetail.value) return [];
  return slotDetail.value.bookings.filter(
    (b) => b.status === 'reservado' || b.status === 'qr_escaneado' || b.status === 'confirmado'
  );
});

const waitlistBookings = computed(() => {
  if (!slotDetail.value) return [];
  return slotDetail.value.bookings.filter((b) => b.status === 'lista_espera' && !b.isTrial);
});

/**
 * Bookings cancelled as part of the current deactivation — these are the
 * ones that will be restored when the admin clicks "Reactivar clase".
 * Mirrors the backend filter in BookingService.restoreCancelledBookingsForSchedule:
 *   status='cancelado' AND cancelledAt >= deactivatedAt.
 * Member-initiated cancellations from before the closure are excluded.
 */
const pendingRestorationBookings = computed(() => {
  if (!slotDetail.value) return [];
  // Per-date cancellation: cutoff = exception createdAt (mirrors the backend
  // filter in BookingService.restoreCancelledBookingsForDate). Whole-slot
  // deactivation: cutoff = deactivatedAt (restoreCancelledBookingsForSchedule).
  const cutoff = slotDetail.value.cancelledForDate
    ? slotDetail.value.exceptionCreatedAt
    : slotDetail.value.schedule.deactivatedAt;
  if (!cutoff) return [];
  return slotDetail.value.bookings.filter(
    (b) => b.status === 'cancelado' && b.cancelledAt !== null && b.cancelledAt >= cutoff
  );
});

const activeRegularBookings = computed(() => activeBookings.value.filter((b) => !b.isTrial));
const activeTrialBookings = computed(() => activeBookings.value.filter((b) => b.isTrial));

const headerActivityName = computed(() => slotDetail.value?.schedule.activityName ?? '');

const headerDayLabel = computed(() => {
  if (!slotDetail.value) return '';
  const dow = slotDetail.value.schedule.dayOfWeek as DayOfWeek;
  return DAY_LABELS[dow] ?? '';
});

const headerDateLabel = computed(() => {
  if (!slotDetail.value) return '';
  const d = new Date(slotDetail.value.date + 'T12:00:00');
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
});

const headerStartTime = computed(() => slotDetail.value?.schedule.startTime ?? '');

// 2026-11-24 (clase 17 h Constitución): la lista del día trae también a los
// de lista de espera. Figuraban como "Reservado" y sumaban en el total de
// presentes (0/23 con 20 reservados + 1 SP + 2 en espera), lo que parecía
// sobrecupo. Ahora van al final, marcados, y solo cuentan si se les marcó
// asistencia (vinieron igual).
function isWaitlistMember(member: SlotAttendanceItem): boolean {
  return member.bookingStatus === 'lista_espera';
}

function waitlistPositionOf(member: SlotAttendanceItem): number | null {
  return (
    slotDetail.value?.bookings.find((b) => b.id === member.bookingId)?.waitlistPosition ?? null
  );
}

function waitlistCaption(member: SlotAttendanceItem): string {
  const position = waitlistPositionOf(member);
  return position ? `Lista de espera · posición ${position}` : 'Lista de espera';
}

// 2026-11-25: darle el presente a alguien de la lista de espera lo pasa a confirmado aunque la
// clase esté llena (el backend lo permite a propósito: vino igual). Ahora el profe lo confirma
// viendo el puesto y el cupo. Lo usan la fila (quickCheckIn) y el buscador (onSubmitAdd).
function confirmWaitlistCheckIn(member: SlotAttendanceItem, onOk: () => void): void {
  $q.dialog({
    title: 'Está en lista de espera',
    message: waitlistCheckInMessage({
      memberName: member.memberName,
      position: waitlistPositionOf(member),
      booked: activeRegularBookings.value.length,
      maxCapacity: slotDetail.value?.maxCapacity ?? 0,
    }),
    cancel: { flat: true, label: 'Volver' },
    ok: { color: 'primary', label: 'Dar presente' },
  }).onOk(onOk);
}

// ─── Lista por accionables (fase 222) ───────────────────────────────────────
// La API arma los grupos (D-01 a D-04); acá solo se reparten las filas. La lista de espera
// queda fuera de los grupos (DP-2) y se dibuja como un último bloque "espera" del MISMO
// v-for, para que la fila (asistencia, regalo de Aura, baja) esté escrita una sola vez.

type TodayBlockKey = RosterBlockKey | 'espera';
type TodayBlock = Omit<RosterBlock<SlotAttendanceItem>, 'key'> & { key: TodayBlockKey };

const todayBlocks = computed(() =>
  buildRosterBlocks(
    attendanceAccionables.value,
    attendanceList.value.filter((m) => !isWaitlistMember(m))
  )
);

const todayWaitlist = computed(() => attendanceList.value.filter((m) => isWaitlistMember(m)));

const todayDisplayBlocks = computed<TodayBlock[]>(() => {
  const blocks: TodayBlock[] = [...todayBlocks.value];
  if (todayWaitlist.value.length > 0) {
    blocks.push({
      key: 'espera',
      title: 'Lista de espera',
      context: '',
      bullets: [],
      rows: todayWaitlist.value.map((row) => ({ row, detail: null })),
    });
  }
  return blocks;
});

/** La lista de espera se dibuja gris y sin viñetas, como "El resto". */
function blockStyleKey(key: TodayBlockKey): RosterBlockKey {
  return key === 'espera' ? 'resto' : key;
}

// Vista futura: las reservas activas (comunes y de prueba) por grupo. "Se restaurarán al
// reactivar" y la lista de espera quedan fuera (D-03).
const futureBlocks = computed(() =>
  buildRosterBlocks(slotDetail.value?.accionables ?? null, activeBookings.value)
);

// D-18: "Ocultar viñetas" es una preferencia por profe, guardada en el servidor.
const accionablesApi = useAccionablesApi();
const hideBullets = computed(() => authStore.user?.accionablesHideBullets === true);
const savingBullets = ref(false);

const showBulletsToggle = computed(() =>
  isPastOrToday.value
    ? hasActionableGroups(todayBlocks.value)
    : hasActionableGroups(futureBlocks.value)
);

async function onToggleBullets() {
  const previous = hideBullets.value;
  const next = !previous;
  savingBullets.value = true;
  if (authStore.user) authStore.user.accionablesHideBullets = next;
  try {
    await accionablesApi.saveHideBullets(next);
  } catch (err: unknown) {
    if (authStore.user) authStore.user.accionablesHideBullets = previous;
    log.error('No se pudo guardar la preferencia de viñetas', {
      error: err instanceof Error ? err.message : String(err),
    });
    $q.notify({ type: 'negative', message: 'No se pudo guardar la preferencia' });
  } finally {
    savingBullets.value = false;
  }
}

const capacityText = computed(() => {
  const max = slotDetail.value?.maxCapacity ?? 0;
  const trials = activeTrialBookings.value.length;
  return `Cupo ${activeRegularBookings.value.length}/${max}${trials > 0 ? ` + ${trials} SP` : ''}`;
});

const summaryText = computed(() => {
  const waiting = waitlistBookings.value.length;
  const waitingText = waiting > 0 ? ` · ${waiting} en espera` : '';
  if (!isPastOrToday.value) {
    const max = slotDetail.value?.maxCapacity ?? 0;
    return `${activeRegularBookings.value.length}/${max} reservas${waitingText}`;
  }
  const expected = attendanceList.value.filter((m) => !isWaitlistMember(m) || m.attendanceId);
  const attended = expected.filter((m) => m.attendanceId).length;
  return `${attended}/${expected.length} presentes · ${capacityText.value}${waitingText}`;
});

// Horario eliminado (definitivo): distinto de cancelado — no se reactiva.
const slotDeletedFrom = computed(() => slotDetail.value?.schedule.deletedFrom ?? null);
const isSlotDeleted = computed(() => slotDeletedFrom.value !== null);
const deletedFromLabel = computed(() =>
  slotDeletedFrom.value ? formatDate(slotDeletedFrom.value) : ''
);

// Un horario eliminado es solo historial: sin lápices de edición.
const canEditActivity = computed(() => !!slotDetail.value && !isSlotDeleted.value);

const canEditTime = computed(() => !!slotDetail.value && !isSlotDeleted.value);

// El server responde 403 a no-owners; el lápiz se oculta para no ofrecer algo que falla.
const canEditCoach = computed(() => authStore.user?.role === 'owner' && !isSlotDeleted.value);

const coachDisplayName = computed(() => {
  const coachId = slotDetail.value?.schedule.coachUserId ?? null;
  if (coachId === null) return 'Profe del turno';
  const coach = coaches.value.find((c) => c.id === coachId);
  return coach ? `${coach.firstName} ${coach.lastName}`.trim() : 'Profe propio';
});

const coachOptions = computed(() => [
  { id: null as number | null, label: 'Profe del turno (sin profe propio)' },
  ...coaches.value.map((c) => ({
    id: c.id as number | null,
    label: `${c.firstName} ${c.lastName}`,
  })),
]);

const timeRangeValid = computed(() => {
  const start = editTimeStart.value;
  const end = editTimeEnd.value;
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return false;
  return end > start;
});

const timeChanged = computed(() => {
  if (!slotDetail.value) return false;
  return (
    editTimeStart.value !== slotDetail.value.schedule.startTime ||
    editTimeEnd.value !== slotDetail.value.schedule.endTime
  );
});

const canSaveTime = computed(() => timeRangeValid.value && timeChanged.value);

const isSlotInactive = computed(
  () => slotDetail.value !== null && !slotDetail.value.schedule.isActive
);
const slotInactiveReason = computed(() => slotDetail.value?.schedule.inactiveReason ?? null);

// Per-date cancellation state (this exact date only).
const isCancelledForDate = computed(() => slotDetail.value?.cancelledForDate ?? false);
const exceptionReason = computed(() => slotDetail.value?.exceptionReason ?? null);

// Effective mode (past=checkin, future=reserve, today=user choice)
const effectiveMode = computed<'checkin' | 'reserve'>(() => {
  if (!isPastOrToday.value) return 'reserve';
  if (!isToday.value) return 'checkin';
  return addMode.value;
});

const addSectionLabel = computed(() =>
  effectiveMode.value === 'checkin' ? 'Marcar asistencia' : 'Agregar reserva'
);

const submitIcon = computed(() => (effectiveMode.value === 'checkin' ? 'how_to_reg' : 'add'));

const activityOptions = computed(() =>
  availableActivities.value.filter((a) => a.isActive).map((a) => ({ id: a.id, name: a.name }))
);

// D-07 (Plan 161): ¿la actividad del slot es especial (requiere pase)? Se
// resuelve matcheando el activityId del schedule contra la lista de actividades
// (cargada al abrir el diálogo). Habilita la advertencia confirmable del staff.
const isSpecialSlot = computed(() => {
  const id = slotDetail.value?.schedule.activityId;
  if (id == null) return false;
  return availableActivities.value.some((a) => a.id === id && a.isSpecial);
});

/** Carga la lista de actividades una vez (para conocer isSpecial del slot). */
async function ensureActivitiesLoaded(): Promise<void> {
  if (availableActivities.value.length > 0) return;
  try {
    availableActivities.value = await schedulingApi.listActivities();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading activities for special check', { error: message });
  }
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function getBookingStatusLabel(status: BookingStatus): string {
  return BOOKING_STATUS_LABELS[status];
}

function getBookingStatusColor(status: BookingStatus): string {
  return BOOKING_STATUS_COLORS[status];
}

// Navega al perfil del alumno. Cierra el dialog antes de empujar la ruta para
// que HorariosPage no quede con el modal montado al volver.
function goToMember(memberId: number): void {
  emit('update:show', false);
  void router.push(`/alumnos/${memberId}`);
}

// 2026-09-26 (feat/admin-sede-visitantes): ¿esta reserva es de un socio de
// OTRA sede que la del slot? Solo importa para admin_sede — para el resto de
// los roles la ficha de cualquier socio sigue abriendo igual que siempre.
function isVisitorBooking(booking: { memberBranchId: number | null }): boolean {
  if (!isAdminSede.value || !slotDetail.value) return false;
  return (
    booking.memberBranchId !== null && booking.memberBranchId !== slotDetail.value.schedule.branchId
  );
}

// Fase 204 (D-10/D-11): una reserva Wellhub se gestiona desde la app de
// Wellhub. En la vista futura el origen sale de `booking.source`; en la vista
// de hoy viene en `isWellhub` del roster. El API igual rechaza con 409.
const WELLHUB_MANAGED_TOOLTIP = 'Se gestiona desde la app de Wellhub';
// Deshacer la visita que validó Wellhub no se puede (el API devuelve 409). La
// presencia marcada a mano (`wellhub_manual`) sí se puede deshacer.
const WELLHUB_VALIDATED_TOOLTIP = 'Esta visita la validó Wellhub';

function isWellhubBooking(booking: { source?: string | null }): boolean {
  return booking.source === 'wellhub';
}

// Igual que goToMember, pero sin link a la ficha para un visitante: la ruta
// `/admin/members/:userId` le da 404 a un admin_sede sobre un socio de otra
// sede (enforceMemberBranchScope), así que ofrecer el link ahí sería un
// callejón sin salida.
function onMemberNameClick(booking: { memberId: number; memberBranchId: number | null }): void {
  if (isVisitorBooking(booking)) return;
  goToMember(booking.memberId);
}

function formatTime(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleTimeString('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

// ─── Data Loading ───────────────────────────────────────────────────────────

/**
 * Con las flechas se puede pasar de horario antes de que vuelva la respuesta
 * del anterior: una respuesta que llega tarde no pisa la del horario abierto.
 */
function isCurrentSlot(scheduleId: number, date: string): boolean {
  return props.scheduleId === scheduleId && props.date === date;
}

async function loadSlotDetail(scheduleId: number, date: string) {
  loadingSlotDetail.value = true;
  slotDetail.value = null;
  try {
    const detail = await schedulingApi.getSlotDetail(scheduleId, date);
    if (!isCurrentSlot(scheduleId, date)) return;
    slotDetail.value = detail;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading slot detail', { error: message });
    $q.notify({ type: 'negative', message: 'Error cargando detalle del horario' });
  } finally {
    loadingSlotDetail.value = false;
  }
}

// ─── Regalo de Aura del profe (fase 215, D-15) ────────────────────────────
// La API decide quién puede dar y a quién (`gift` por fila); acá solo la ventana y la marca
// optimista de "dado". Antes vivía en `SlotAttendancePanel`, que no se abría desde ninguna pantalla.

interface GiftTarget {
  attendanceId: number;
  memberName: string;
}

/**
 * Con el módulo de Aura apagado en el gimnasio no hay nada de regalos: la misma señal que usa la
 * app (`auraEarned` de `/auth/me`, en null con el módulo apagado).
 */
const giftUiEnabled = computed(() => TEMPLO_ENABLED && authStore.auraEnabled);
const giftDialogOpen = ref(false);
const giftTarget = ref<GiftTarget | null>(null);

// Quién regala lo decide la API (rol o permiso por persona, `canGiveCoachGift` de `/auth/me`).
const giftDisabledNote = computed(() =>
  coachGiftDisabledNote(authStore.user?.canGiveCoachGift === true)
);

function openGift(member: SlotAttendanceItem) {
  if (!member.attendanceId) return;
  giftTarget.value = { attendanceId: member.attendanceId, memberName: member.memberName };
  giftDialogOpen.value = true;
}

function markGiftGiven(amount: number | null, reason: GiftReasonCode | null) {
  const target = giftTarget.value;
  if (!target) return;
  const row = attendanceList.value.find((m) => m.attendanceId === target.attendanceId);
  if (!row?.gift) return;
  row.gift = {
    state: 'dado',
    amount: amount ?? row.gift.amount,
    reason,
  };
}

function onGiftGiven(payload: {
  amount: number;
  reason: GiftReasonCode;
  giftsInSession: number | null;
}) {
  markGiftGiven(payload.amount, payload.reason);
  // El conteo nuevo sale del servidor; si una API vieja no lo manda, se suma uno al local.
  if (payload.giftsInSession !== null) {
    coachGiftsInSession.value = payload.giftsInSession;
  } else if (coachGiftsInSession.value !== null) {
    coachGiftsInSession.value += 1;
  }
}

function onGiftAlreadyGiven() {
  markGiftGiven(null, null);
}

/** La API dijo que la fila cambió (asistencia borrada, ventana vencida): se recarga la lista. */
function onGiftStale() {
  if (props.scheduleId) void loadAttendance(props.scheduleId, props.date);
}

async function loadAttendance(scheduleId: number, date: string) {
  loadingAttendance.value = true;
  try {
    const result = await attendanceApi.getSlotAttendance(scheduleId, date);
    if (!isCurrentSlot(scheduleId, date)) return;
    attendanceList.value = result.members;
    attendanceAccionables.value = result.accionables ?? null;
    coachGiftAmount.value = result.coachGiftAmount ?? null;
    coachGiftWarnAfter.value = result.coachGiftWarnAfter ?? null;
    coachGiftsInSession.value = result.coachGiftsInSession ?? null;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading attendance', { error: message });
  } finally {
    loadingAttendance.value = false;
  }
}

async function refreshAll() {
  if (!props.scheduleId) return;
  await loadSlotDetail(props.scheduleId, props.date);
  if (isPastOrToday.value) {
    await loadAttendance(props.scheduleId, props.date);
  } else {
    attendanceList.value = [];
    attendanceAccionables.value = null;
  }
}

// ─── Slot toggle (deactivate / reactivate) ────────────────────────────────

function openDeactivateDialog() {
  deactivateReason.value = '';
  // Past dates can't take a per-date exception (the class already ran), so
  // the whole-template scope is the only meaningful option there.
  deactivateScope.value = isPastOrToday.value && !isToday.value ? 'all' : 'date';
  deactivateDialogOpen.value = true;
}

async function applyDeactivate() {
  if (!props.scheduleId) return;
  togglingSlot.value = true;
  try {
    let cancelledBookings = 0;
    if (deactivateScope.value === 'date') {
      const result = await schedulingApi.cancelScheduleDate(
        props.scheduleId,
        props.date,
        deactivateReason.value.trim() || null
      );
      cancelledBookings = result.cancelledBookings;
    } else {
      const result = await schedulingApi.toggleSchedule(
        props.scheduleId,
        false,
        deactivateReason.value.trim() || null
      );
      cancelledBookings = result.cancelledBookings;
    }
    deactivateDialogOpen.value = false;
    const scopeLabel =
      deactivateScope.value === 'date' ? 'Clase cancelada para esta fecha.' : 'Clase cancelada.';
    const msg =
      cancelledBookings > 0
        ? `${scopeLabel} ${cancelledBookings} reserva${
            cancelledBookings === 1 ? '' : 's'
          } cancelada${cancelledBookings === 1 ? '' : 's'}.`
        : scopeLabel;
    $q.notify({ type: 'positive', message: msg });
    await refreshAll();
    emit('bookings-changed');
  } catch (err: unknown) {
    const message = extractError(err, 'Error cancelando la clase');
    log.warn('Deactivate slot rejected', { error: message });
    $q.notify({ type: 'negative', message });
  } finally {
    togglingSlot.value = false;
  }
}

async function applyRestoreDate() {
  if (!props.scheduleId) return;
  togglingSlot.value = true;
  try {
    const result = await schedulingApi.restoreScheduleDate(props.scheduleId, props.date);
    const msg =
      result.restoredBookings > 0
        ? `Fecha restaurada. ${result.restoredBookings} reserva${
            result.restoredBookings === 1 ? '' : 's'
          } restaurada${result.restoredBookings === 1 ? '' : 's'}.`
        : 'Fecha restaurada.';
    $q.notify({ type: 'positive', message: msg });
    await refreshAll();
    emit('bookings-changed');
  } catch (err: unknown) {
    const message = extractError(err, 'Error restaurando la fecha');
    log.warn('Restore date rejected', { error: message });
    $q.notify({ type: 'negative', message });
  } finally {
    togglingSlot.value = false;
  }
}

async function applyReactivate() {
  if (!props.scheduleId) return;
  togglingSlot.value = true;
  try {
    const result = await schedulingApi.toggleSchedule(props.scheduleId, true, null);
    const msg =
      result.restoredBookings > 0
        ? `Clase reactivada. ${result.restoredBookings} reserva${
            result.restoredBookings === 1 ? '' : 's'
          } restaurada${result.restoredBookings === 1 ? '' : 's'}.`
        : 'Clase reactivada.';
    $q.notify({ type: 'positive', message: msg });
    await refreshAll();
    emit('bookings-changed');
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error reactivating slot', { error: message });
    $q.notify({ type: 'negative', message: 'Error reactivando la clase' });
  } finally {
    togglingSlot.value = false;
  }
}

// ─── Member Search ──────────────────────────────────────────────────────────

function onMemberSearch(val: string, update: (fn: () => void) => void, _abort: () => void) {
  memberSearchQuery.value = val;
  const crossBranch = isAdminSede.value && searchOtherBranches.value;
  // Mismo piso que el server (meetsVisitorSearchThreshold): evita un request
  // que el backend va a rechazar con 400 apenas el admin_sede tipeó 1-2
  // letras con el toggle prendido.
  const minLength = crossBranch ? 3 : 2;
  if (!val || val.length < minLength) {
    update(() => {
      memberSearchResults.value = [];
    });
    return;
  }
  searchingMembers.value = true;
  membersApi
    .searchMembers(val, 10, { includeOtherBranches: crossBranch })
    .then((members) => {
      update(() => {
        memberSearchResults.value = members.map((m) => ({
          id: m.id,
          displayLabel: `${m.firstName} ${m.lastName}${m.dni ? ` (${m.dni})` : ''}`,
          isOtherBranch: m.isOtherBranch === true,
          branchName: m.visitorBranchName ?? null,
        }));
      });
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      log.error('Error searching members', { error: message });
      update(() => {
        memberSearchResults.value = [];
      });
    })
    .finally(() => {
      searchingMembers.value = false;
    });
}

// ─── Submit ────────────────────────────────────────────────────────────────

async function onSubmitAdd() {
  if (!slotAddMember.value || !props.scheduleId) return;
  // D-07 (Plan 161): reserva manual de una actividad especial → advertencia
  // confirmable (bypass de staff del gating de pase). El backend valida y avisa
  // con detalle si el alumno no tiene un pase activo.
  if (effectiveMode.value === 'reserve' && isSpecialSlot.value) {
    $q.dialog({
      title: 'Actividad especial (requiere pase)',
      message:
        'Estás reservando manualmente una actividad especial. Si el alumno no tiene un pase de actividades activo, la reserva se registrará igual como excepción del staff. ¿Confirmás?',
      cancel: { flat: true, label: 'Volver' },
      ok: { color: 'primary', label: 'Confirmar reserva' },
    }).onOk(() => {
      void doSubmitAdd();
    });
    return;
  }
  // Presente por el buscador a alguien que ya figura en la lista de espera: mismo aviso que la fila.
  if (effectiveMode.value !== 'reserve') {
    const selectedId = slotAddMember.value.id;
    const waitlisted = attendanceList.value.find(
      (m) => m.memberId === selectedId && isWaitlistMember(m) && !m.attendanceId
    );
    if (waitlisted) {
      confirmWaitlistCheckIn(waitlisted, () => void doSubmitAdd());
      return;
    }
  }
  await doSubmitAdd();
}

async function doSubmitAdd() {
  if (!slotAddMember.value || !props.scheduleId) return;
  submitting.value = true;
  try {
    if (effectiveMode.value === 'reserve') {
      const result = await schedulingApi.adminAddBooking({
        scheduleId: props.scheduleId,
        memberId: slotAddMember.value.id,
        date: props.date,
      });
      $q.notify({ type: 'positive', message: 'Reserva agregada' });
      if (result.warnings?.length) {
        for (const warning of result.warnings) {
          $q.notify({ type: 'warning', message: warning, timeout: 5000 });
        }
      }
    } else {
      const result = await attendanceApi.coachCheckIn(
        props.scheduleId,
        props.date,
        slotAddMember.value.id,
        checkInReason.value.trim() || undefined
      );
      if (result.warnings?.length) {
        $q.notify({
          type: 'warning',
          message: `Asistencia registrada con advertencias: ${result.warnings.join(', ')}`,
          timeout: 5000,
        });
      } else {
        $q.notify({ type: 'positive', message: 'Asistencia registrada' });
      }
    }
    slotAddMember.value = null;
    checkInReason.value = '';
    memberSearchResults.value = [];
    await refreshAll();
    emit('bookings-changed');
  } catch (err: unknown) {
    // 4xx from the API are validation errors (slot inactivo, duplicado,
    // ya tiene asistencia, etc) — surface the backend message to the
    // admin and log as warn so Sentry isn't swamped by every business
    // rejection. log.error is reserved for unexpected failures (5xx,
    // network, JS bugs).
    const fallback =
      effectiveMode.value === 'reserve'
        ? 'Error agregando reserva'
        : 'Error registrando asistencia';
    const message = extractError(err, fallback);
    log.warn('Submit add rejected', { error: message });
    $q.notify({ type: 'negative', message });
  } finally {
    submitting.value = false;
  }
}

// ─── Attendance row actions ─────────────────────────────────────────────────

function quickCheckIn(member: SlotAttendanceItem) {
  if (isWaitlistMember(member)) {
    confirmWaitlistCheckIn(member, () => void doQuickCheckIn(member));
    return;
  }
  void doQuickCheckIn(member);
}

async function doQuickCheckIn(member: SlotAttendanceItem) {
  if (!props.scheduleId) return;
  try {
    const result = await attendanceApi.coachCheckIn(
      props.scheduleId,
      props.date,
      member.memberId,
      undefined
    );
    if (result.warnings?.length) {
      $q.notify({
        type: 'warning',
        message: `Asistencia registrada con advertencias: ${result.warnings.join(', ')}`,
        timeout: 5000,
      });
    } else {
      $q.notify({ type: 'positive', message: 'Asistencia registrada' });
    }
    await refreshAll();
    emit('bookings-changed');
  } catch (err: unknown) {
    const message = extractError(err, 'Error registrando asistencia');
    log.warn('Quick check-in rejected', { error: message });
    $q.notify({ type: 'negative', message });
  }
}

function confirmRemoveCheckIn(member: SlotAttendanceItem) {
  if (!member.attendanceId) return;
  $q.dialog({
    title: 'Eliminar asistencia',
    message: `Eliminar asistencia de ${member.memberName}? Se revertirá el AURA y las clases, y se anulan los regalos de Aura de esa clase.`,
    cancel: { label: 'Cancelar', flat: true },
    ok: { label: 'Eliminar', color: 'negative' },
  }).onOk(async () => {
    try {
      await attendanceApi.removeCheckIn(member.attendanceId!);
      $q.notify({ type: 'positive', message: 'Asistencia eliminada' });
      await refreshAll();
      emit('bookings-changed');
    } catch (err: unknown) {
      const message = extractError(err, 'Error eliminando asistencia');
      log.warn('Remove check-in rejected', { error: message });
      $q.notify({ type: 'negative', message });
    }
  });
}

// ─── Booking row action (future) ───────────────────────────────────────────

async function onRemoveBooking(bookingId: number) {
  $q.dialog({
    title: 'Eliminar reserva',
    message: 'Esta seguro que desea eliminar esta reserva?',
    cancel: { label: 'Cancelar', flat: true },
    ok: { label: 'Eliminar', color: 'negative' },
  }).onOk(async () => {
    try {
      await schedulingApi.adminRemoveBooking(bookingId);
      $q.notify({ type: 'positive', message: 'Reserva eliminada' });
      await refreshAll();
      emit('bookings-changed');
    } catch (err: unknown) {
      const message = extractError(err, 'Error eliminando reserva');
      log.warn('Remove booking rejected', { error: message });
      $q.notify({ type: 'negative', message });
    }
  });
}

// ─── Activity edit ─────────────────────────────────────────────────────────

async function startEditActivity() {
  editingTime.value = false;
  editingCoach.value = false;
  if (availableActivities.value.length === 0) {
    try {
      availableActivities.value = await schedulingApi.listActivities();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      log.error('Error loading activities', { error: message });
      $q.notify({ type: 'negative', message: 'Error cargando actividades' });
      return;
    }
  }
  selectedActivityId.value = slotDetail.value?.schedule.activityId ?? null;
  editingActivity.value = true;
}

async function saveActivityChange() {
  if (!slotDetail.value || !selectedActivityId.value) return;
  const scheduleId = slotDetail.value.schedule.id;
  const activityId = selectedActivityId.value;
  savingActivity.value = true;
  try {
    await schedulingApi.updateScheduleActivity(scheduleId, activityId);
    $q.notify({
      type: 'positive',
      message: 'Actividad actualizada — las reservas existentes se mantienen',
    });
    editingActivity.value = false;
    await refreshAll();
    emit('bookings-changed');
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error updating schedule activity', { error: message });
    $q.notify({ type: 'negative', message: 'Error actualizando actividad' });
  } finally {
    savingActivity.value = false;
  }
}

// ─── Time edit ──────────────────────────────────────────────────────────────

function startEditTime() {
  if (!slotDetail.value) return;
  editingActivity.value = false;
  editingCoach.value = false;
  editTimeStart.value = slotDetail.value.schedule.startTime;
  editTimeEnd.value = slotDetail.value.schedule.endTime;
  editingTime.value = true;
}

async function saveTimeChange() {
  if (!slotDetail.value || !canSaveTime.value) return;
  const scheduleId = slotDetail.value.schedule.id;
  const startTime = editTimeStart.value;
  const endTime = editTimeEnd.value;
  savingTime.value = true;
  try {
    await schedulingApi.updateScheduleTime(scheduleId, startTime, endTime);
    $q.notify({ type: 'positive', message: 'Hora actualizada' });
    editingTime.value = false;
    await refreshAll();
    emit('bookings-changed');
  } catch (err: unknown) {
    const message = extractError(err, 'Error cambiando la hora del horario');
    log.error('Error updating schedule time', { error: message });
    $q.notify({ type: 'negative', message });
  } finally {
    savingTime.value = false;
  }
}

// ─── Coach edit ─────────────────────────────────────────────────────────────

/** Carga (una vez por sede) los profes asignables al horario. */
async function ensureCoachesLoaded(): Promise<boolean> {
  const branchId = slotDetail.value?.schedule.branchId;
  if (branchId === undefined) return false;
  if (coachesBranchId.value === branchId) return true;
  try {
    coaches.value = await ratingsApi.getCoachesForBranch(branchId);
    coachesBranchId.value = branchId;
    return true;
  } catch (err: unknown) {
    const message = extractError(err, 'Error cargando profes');
    log.error('Error loading coaches', { error: message });
    return false;
  }
}

async function startEditCoach() {
  if (!slotDetail.value) return;
  if (!(await ensureCoachesLoaded())) {
    $q.notify({ type: 'negative', message: 'Error cargando profes' });
    return;
  }
  editingActivity.value = false;
  editingTime.value = false;
  selectedCoachId.value = slotDetail.value?.schedule.coachUserId ?? null;
  editingCoach.value = true;
}

async function saveCoachChange() {
  if (!slotDetail.value) return;
  const scheduleId = slotDetail.value.schedule.id;
  savingCoach.value = true;
  try {
    await schedulingApi.updateScheduleCoach(scheduleId, selectedCoachId.value);
    $q.notify({ type: 'positive', message: 'Profe del horario actualizado' });
    editingCoach.value = false;
    await refreshAll();
    emit('bookings-changed');
  } catch (err: unknown) {
    const message = extractError(err, 'Error asignando el profe del horario');
    log.error('Error updating schedule coach', { error: message });
    $q.notify({ type: 'negative', message });
  } finally {
    savingCoach.value = false;
  }
}

// ─── Trial booking (Phase 103) ─────────────────────────────────────────────

function buildTrialLabel(u: {
  firstName: string;
  lastName: string;
  phone: string | null;
  dni: string | null;
}): string {
  const name = `${u.firstName} ${u.lastName}`.trim();
  const extras = [u.dni, u.phone].filter(Boolean).join(' · ');
  return extras ? `${name} (${extras})` : name;
}

async function loadEligibleTrials() {
  if (!slotDetail.value) return;
  loadingEligibles.value = true;
  try {
    const res = await schedulingApi.listEligibleTrials(slotDetail.value.schedule.branchId);
    eligibleTrialsAll.value = res.users.map((u) => ({
      ...u,
      displayLabel: buildTrialLabel(u),
    }));
    eligibleTrials.value = eligibleTrialsAll.value;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    log.error('Error loading eligible trials', { error: message });
    $q.notify({ type: 'negative', message: 'Error cargando alumnos en prueba' });
    eligibleTrialsAll.value = [];
    eligibleTrials.value = [];
  } finally {
    loadingEligibles.value = false;
  }
}

function filterEligibleTrials(val: string, update: (fn: () => void) => void): void {
  update(() => {
    const q = val.trim().toLowerCase();
    if (!q) {
      eligibleTrials.value = eligibleTrialsAll.value;
      return;
    }
    eligibleTrials.value = eligibleTrialsAll.value.filter((u) =>
      u.displayLabel.toLowerCase().includes(q)
    );
  });
}

async function onBookTrial() {
  if (!selectedTrialUser.value || !slotDetail.value) return;
  bookingTrial.value = true;
  try {
    await schedulingApi.bookTrial({
      userId: selectedTrialUser.value.id,
      scheduleId: slotDetail.value.schedule.id,
      bookingDate: props.date,
    });
    $q.notify({ type: 'positive', message: 'Sesión de prueba reservada' });
    selectedTrialUser.value = null;
    trialFormOpen.value = false;
    await refreshAll();
    emit('bookings-changed');
  } catch (err: unknown) {
    const fallback = err instanceof Error ? err.message : 'Error reservando sesión de prueba';
    const msg = schedulingApi.error.value ?? fallback;
    // 4xx = validación de negocio (sin cupo de prueba, sede, etc.): el admin ya ve
    // el motivo en el notify, no es un bug → warn (no va a Sentry).
    if (isExpectedClientError(err)) log.warn('Error booking trial', { error: msg });
    else log.error('Error booking trial', { error: msg });
    $q.notify({ type: 'negative', message: msg, timeout: 5000 });
  } finally {
    bookingTrial.value = false;
  }
}

// ─── Inline soft-register for SP ────────────────────────────────────────────
// Persona se presenta a la puerta → admin abre slot → crea alumno en prueba
// + reserva en este horario en una sola acción. The TrialMemberFormDialog
// stays mounted inside this dialog so we don't lose context (the previous
// flow redirected to /alumnos which forced the admin to manually walk back).

const createTrialMemberOpen = ref(false);

// We feed the trial dialog just this slot's sede — branchId is locked, so
// no need to load the full BranchOption[] list.
const trialDialogBranches = computed<BranchOption[]>(() => {
  if (!slotDetail.value) return [];
  return [
    {
      id: slotDetail.value.schedule.branchId,
      name: slotDetail.value.schedule.branchName,
    },
  ];
});

function onOpenCreateTrialMember(): void {
  if (!slotDetail.value) return;
  createTrialMemberOpen.value = true;
}

// On successful soft-register, immediately book the just-created prueba
// user into this slot. The user is in 'prueba' status with branch = this
// slot's branch, so bookTrial passes its eligibility checks.
async function onTrialMemberCreated(member: MemberProfile): Promise<void> {
  if (!slotDetail.value) return;
  bookingTrial.value = true;
  try {
    await schedulingApi.bookTrial({
      userId: member.id,
      scheduleId: slotDetail.value.schedule.id,
      bookingDate: props.date,
    });
    $q.notify({ type: 'positive', message: 'Alumno creado y reservado para esta clase' });
    trialFormOpen.value = false;
    await refreshAll();
    emit('bookings-changed');
  } catch (err: unknown) {
    // Booking failed but the user already exists — surface the reason so
    // the admin can fix it (e.g. branch mismatch, prior trial conflict) and
    // retry via the "Buscar alumno en prueba" picker.
    const fallback = err instanceof Error ? err.message : 'Error reservando sesión de prueba';
    const msg = schedulingApi.error.value ?? fallback;
    // 4xx = validación de negocio (sin cupo de prueba, sede, etc.): el admin ya ve
    // el motivo en el notify, no es un bug → warn (no va a Sentry).
    if (isExpectedClientError(err))
      log.warn('Error booking trial after soft register', { error: msg });
    else log.error('Error booking trial after soft register', { error: msg });
    $q.notify({
      type: 'warning',
      message: `Alumno creado pero la reserva falló: ${msg}. Buscalo en la lista para reservar.`,
      timeout: 7000,
    });
    await loadEligibleTrials();
  } finally {
    bookingTrial.value = false;
  }
}

// Re-fetch eligibles when the toggle opens, so the list reflects newly
// created prueba alumnos without forcing a dialog reopen.
watch(trialFormOpen, (open) => {
  if (open) {
    selectedTrialUser.value = null;
    void loadEligibleTrials();
  }
});

// ─── Watchers ───────────────────────────────────────────────────────────────

// Resolver el nombre del profe propio (solo lectura) sin esperar al editor.
watch(
  () => slotDetail.value?.schedule.coachUserId ?? null,
  (coachId) => {
    if (coachId !== null) void ensureCoachesLoaded();
  }
);

/**
 * Deja el modal como recién abierto para el horario actual: sin ediciones a
 * medio hacer ni la lista del horario anterior, y recarga todo.
 */
function resetAndLoad() {
  if (!props.scheduleId) return;
  attendanceList.value = [];
  attendanceAccionables.value = null;
  slotAddMember.value = null;
  memberSearchResults.value = [];
  searchOtherBranches.value = false;
  checkInReason.value = '';
  editingActivity.value = false;
  editingTime.value = false;
  editingCoach.value = false;
  trialFormOpen.value = false;
  selectedTrialUser.value = null;
  eligibleTrialsAll.value = [];
  eligibleTrials.value = [];
  addMode.value = isToday.value ? 'checkin' : isPastOrToday.value ? 'checkin' : 'reserve';
  refreshAll();
  void ensureActivitiesLoaded();
}

// Un solo watcher para abrir y para las flechas (la página cambia de horario
// con el modal abierto): al abrir desde la grilla cambian `scheduleId`, `date`
// y `show` en el mismo tick, y con dos watchers se cargaría dos veces.
watch(
  () => [props.show, props.scheduleId, props.date] as const,
  ([show]) => {
    if (show) resetAndLoad();
  }
);
</script>

<style scoped>
/* Flechas a los costados de la tarjeta, sobre el fondo oscuro del modal. El
   contenedor del q-dialog no recibe clicks (no-pointer-events): hay que
   habilitarlos en las flechas. */
.slot-dialog-nav__arrow {
  pointer-events: all;
  flex: none;
  margin: 0 8px;
  background: #fff;
  color: #4a443b;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
}
/* Pantalla angosta: no hay lugar afuera de la tarjeta, y el contenedor del
   q-dialog (flex con wrap) las mandaría a otra fila. Se apoyan sobre los bordes
   de la tarjeta, a media altura. 700px = tarjeta 500 + flechas 96 + márgenes
   del diálogo 48, con resto. */
@media (max-width: 699px) {
  .slot-dialog-nav__arrow {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    margin: 0;
    z-index: 2;
  }
  .slot-dialog-nav__arrow--prev {
    left: 4px;
  }
  .slot-dialog-nav__arrow--next {
    right: 4px;
  }
}
/* Columna de la foto en las reservas a futuro: más angosta que el avatar
   estándar de Quasar (56px) para no quitarle lugar al nombre. */
.roster-avatar-col {
  min-width: 0;
  padding-right: 12px;
}
.slot-dialog__close {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 1;
}

.slot-dialog__header {
  padding-right: 48px;
}

.slot-header__title {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

/* Nombres de alumnos clickeables → perfil del alumno */
/* Color de texto original (negro heredado), solo se distingue por el subrayado. */
.member-name-link {
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* Dato del grupo bajo el nombre (D-19), como el "por qué" del sketch 053. */
.accionable-detail {
  font-size: 12.5px;
  color: #4a443b;
}
</style>
