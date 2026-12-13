import { BadRequestException } from '@nestjs/common';
import { generateSlotWindows, validateScheduleWindow } from '../time.util';

describe('Schedules time & break utilities', () => {
  it('validates working shift with intra-shift break and generates slots skipping break', () => {
    const win = validateScheduleWindow({
      startTime: '08:00',
      endTime: '15:00',
      breakStartTime: '12:00',
      breakEndTime: '13:00',
      slotDurationMin: 30,
    });

    const slots = generateSlotWindows({
      startMin: win.start.minutes,
      endMin: win.end.minutes,
      breakStartMin: win.breakStart!.minutes,
      breakEndMin: win.breakEnd!.minutes,
      slotDurationMin: 30,
    });

    // 08:00-12:00 = 8 slots; 13:00-15:00 = 4 slots -> 12 slots total
    expect(slots).toHaveLength(12);
    expect(slots.some((s) => s.startMin >= 12 * 60 && s.startMin < 13 * 60)).toBe(false);
  });

  it('rejects inverted time ranges and invalid breaks', () => {
    expect(() =>
      validateScheduleWindow({
        startTime: '14:00',
        endTime: '09:00',
        slotDurationMin: 20,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      validateScheduleWindow({
        startTime: '08:00',
        endTime: '14:00',
        breakStartTime: '13:00',
        breakEndTime: '15:00',
        slotDurationMin: 20,
      }),
    ).toThrow(BadRequestException);
  });
});
