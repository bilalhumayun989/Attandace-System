const toDate = (value) => value ? new Date(value) : null;

// Keep attendance rows on their stored workday so each date retains its own status.
export const prepareAttendanceForDisplay = (attendance) => attendance.map(record => ({
    ...record,
    shifts: (record.shifts || []).map(shift => ({ ...shift }))
}));
export const formatAttendanceDateTime = (value) => {
    const date = toDate(value);
    if (!date || Number.isNaN(date.getTime())) return '--:--';
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Karachi',
        day: '2-digit',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
    }).formatToParts(date).map(part => [part.type, part.value]));
    return `${parts.day}-${parts.month} ${parts.hour}:${parts.minute} ${parts.dayPeriod}`;
};
