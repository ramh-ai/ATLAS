const DAY_MS = 24 * 60 * 60 * 1000;

export function getRg08Schedule(
  eventStart: Date,
  paymentDeadlineDays: number,
  reminderDays: number
) {
  const deadlineDate = new Date(eventStart.getTime() - paymentDeadlineDays * DAY_MS);

  return {
    deadlineDate,
    reminderDate: new Date(deadlineDate.getTime() - reminderDays * DAY_MS),
  };
}

export function getRg08AutomaticAction(
  now: Date,
  schedule: ReturnType<typeof getRg08Schedule>
): "remind" | "withdraw" | null {
  if (now >= schedule.deadlineDate) return "withdraw";
  if (now >= schedule.reminderDate) return "remind";
  return null;
}
