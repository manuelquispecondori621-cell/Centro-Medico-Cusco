'use client';

import * as React from 'react';
import type { DateSelectArg, EventClickArg, EventInput } from '@fullcalendar/core';
import esLocale from '@fullcalendar/core/locales/es';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import type { AppointmentRecord } from '@/lib/clinical-api';

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  PROGRAMADA: { bg: '#0f4c81', text: '#ffffff' },
  EN_ESPERA: { bg: '#d97706', text: '#ffffff' },
  EN_CONSULTA: { bg: '#0d9488', text: '#ffffff' },
  ATENDIDA: { bg: '#059669', text: '#ffffff' },
  CANCELADA: { bg: '#64748b', text: '#ffffff' },
  NO_ASISTIO: { bg: '#b91c1c', text: '#ffffff' },
};

interface Props {
  appointments: AppointmentRecord[];
  initialDate: string;
  initialView: 'timeGridWeek' | 'timeGridDay' | 'dayGridMonth';
  onSelectAppointment: (appt: AppointmentRecord) => void;
  onSelectDateRange?: (dateIso: string, startTime: string) => void;
  onDatesChange?: (startIso: string) => void;
}

export function AgendaFullCalendar({
  appointments,
  initialDate,
  initialView,
  onSelectAppointment,
  onSelectDateRange,
  onDatesChange,
}: Props): React.JSX.Element {
  const calendarRef = React.useRef<FullCalendar | null>(null);

  React.useEffect(() => {
    const api = calendarRef.current?.getApi();
    if (!api) return;
    api.gotoDate(initialDate);
  }, [initialDate]);

  React.useEffect(() => {
    const api = calendarRef.current?.getApi();
    if (!api) return;
    if (api.view.type !== initialView) {
      api.changeView(initialView);
    }
  }, [initialView]);

  const events = React.useMemo<EventInput[]>(
    () =>
      appointments.map((appt) => {
        const colors = STATUS_COLORS[appt.status] ?? { bg: '#0f4c81', text: '#ffffff' };
        return {
          id: appt.id,
          title: `${appt.patient.fullName} · ${appt.specialty.name}`,
          start: appt.startsAt,
          end: appt.endsAt,
          backgroundColor: colors.bg,
          borderColor: colors.bg,
          textColor: colors.text,
          extendedProps: { appointment: appt },
        };
      }),
    [appointments],
  );

  function handleEventClick(info: EventClickArg): void {
    const appt = info.event.extendedProps['appointment'] as AppointmentRecord | undefined;
    if (appt) onSelectAppointment(appt);
  }

  function handleDateSelect(info: DateSelectArg): void {
    if (!onSelectDateRange) return;
    const dateIso = info.startStr.slice(0, 10);
    const startTime = info.startStr.length >= 16 ? info.startStr.slice(11, 16) : '08:00';
    onSelectDateRange(dateIso, startTime);
  }

  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <FullCalendar
        ref={calendarRef}
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        locales={[esLocale]}
        locale="es"
        initialView={initialView}
        initialDate={initialDate}
        headerToolbar={{
          left: 'prev,next today',
          center: 'title',
          right: 'timeGridDay,timeGridWeek,dayGridMonth',
        }}
        slotMinTime="07:00:00"
        slotMaxTime="21:00:00"
        slotDuration="00:20:00"
        allDaySlot={false}
        selectable
        selectMirror
        nowIndicator
        height="auto"
        events={events}
        eventClick={handleEventClick}
        select={handleDateSelect}
        datesSet={(arg) => {
          if (onDatesChange) {
            onDatesChange(arg.startStr.slice(0, 10));
          }
        }}
      />
    </div>
  );
}
