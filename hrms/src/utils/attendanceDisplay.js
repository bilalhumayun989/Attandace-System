const toDate = (value) => value ? new Date(value) : null;
const isSixAm = (value) => {
    const date = toDate(value);
    return Boolean(date && !Number.isNaN(date.getTime()) &&
        new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hour12: false }).format(date) === '06:00');
};

// Payroll stores overnight work as 06:00 segments on adjacent workdays. For
// attendance views, join those allocations back into the actual punch session.
export const prepareAttendanceForDisplay = (attendance = []) => {
    const records = attendance.map(record => ({
        ...record,
        shifts: (record.shifts || []).map(shift => ({ ...shift }))
    }));
    const hiddenRows = new Set();

    records.forEach((record, recordIndex) => {
        const userId = String(record.userId?._id || record.userId || '');
        record.shifts.forEach(shift => {
            if (!shift.checkIn || !shift.checkOut || (shift.checkOutSource !== 'boundary' && !isSixAm(shift.checkOut))) return;
            const sessionStart = +new Date(shift.sessionStart || shift.checkIn);
            const boundary = +new Date(shift.checkOut);
            for (let nextIndex = 0; nextIndex < records.length; nextIndex++) {
                if (nextIndex === recordIndex) continue;
                const nextRecord = records[nextIndex];
                if (String(nextRecord.userId?._id || nextRecord.userId || '') !== userId) continue;
                const continuation = nextRecord.shifts.find(candidate =>
                    candidate.checkIn && +new Date(candidate.checkIn) === boundary &&
                    (!candidate.sessionStart || +new Date(candidate.sessionStart) === sessionStart)
                );
                if (!continuation) continue;

                shift.checkIn = new Date(sessionStart);
                shift.checkOut = continuation.checkOut || null;
                shift.sessionStart = new Date(sessionStart);
                shift.duration = (shift.duration || 0) + (continuation.duration || 0);
                record.duration = (record.duration || 0) + (continuation.duration || 0);
                shift.checkOutSource = continuation.checkOutSource;
                shift.missed = Boolean(continuation.missed);
                nextRecord.shifts = nextRecord.shifts.filter(item => item !== continuation);
                nextRecord.duration = Math.max(0, (nextRecord.duration || 0) - (continuation.duration || 0));
                if (!nextRecord.shifts.length && +new Date(nextRecord.checkIn) === boundary) hiddenRows.add(nextIndex);
                break;
            }
        });
    });

    return records.filter((record, index) => !hiddenRows.has(index))
        .map(record => ({ ...record, shifts: record.shifts.filter(shift =>
            !(shift.checkInSource === 'boundary' && shift.checkOutSource === 'boundary')) }));
};

export const formatAttendanceDateTime = (value) => {
    const date = toDate(value);
    if (!date || Number.isNaN(date.getTime())) return '--:--';
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', hour: 'numeric',
        minute: '2-digit', hour12: true
    }).formatToParts(date).map(part => [part.type, part.value]));
    return `${parts.day}-${parts.month} ${parts.hour}:${parts.minute} ${parts.dayPeriod}`;
};
