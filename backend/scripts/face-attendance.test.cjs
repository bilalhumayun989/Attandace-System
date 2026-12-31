// Fingerprint + face kiosk attendance over real HTTP. Uses a disposable local MongoDB, never .env.
// Needs: npm i --no-save mongodb-memory-server
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const express = require('express');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const tenant = '000000000000000000000002', otherTenant = '000000000000000000000009';
const both = '000000000000000000000011', faceOnly = '000000000000000000000012';
const none = '000000000000000000000013', foreign = '000000000000000000000014', deleted = '000000000000000000000015';
const token = 'k'.repeat(40);
process.env.HRMS_KIOSK_TOKEN = token;
process.env.HRMS_ENROLL_TOKEN = 'e'.repeat(40);
process.env.HRMS_KIOSK_ADMIN_ID = tenant;

const Attendance = require('../models/Attendance');
const User = require('../models/User');
const face = seed => Array.from({ length: 128 }, (_, i) => Math.sin(seed * 100 + i) / 5);
const finger = Buffer.alloc(400, 1).toString('base64');
let database, server, base, serial = 0;

test.before(async () => {
    database = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(database.getUri(), { dbName: 'face_attendance_tests' });
    await Promise.all([Attendance.init(), User.init()]);
    const app = express();
    app.use(express.json());
    app.use('/api/attendance', require('../routes/attendanceFingerprint.routes'));
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    base = 'http://127.0.0.1:' + server.address().port + '/api/attendance';
}, { timeout: 120000 });
test.after(async () => { server?.close(); await mongoose.disconnect(); await database?.stop(); setImmediate(() => process.exit()); });
test.beforeEach(async () => {
    await Attendance.deleteMany({}); await User.deleteMany({});
    const make = (_id, extra) => ({ _id, adminId: tenant, employeeId: 'E' + _id.slice(-2), name: 'Emp ' + _id.slice(-2),
        password: 'test-only', department: 'Test', joinDate: '2026-10-10', ...extra });
    await User.create([
        make(both, { fingerprintTemplate: finger, faceEnrolled: true, faceDescriptors: [face(1), face(2)] }),
        make(faceOnly, { faceEnrolled: true, faceDescriptors: [face(3), [1, 2, 3]] }),
        make(none, {}),
        make(foreign, { adminId: otherTenant, faceEnrolled: true, faceDescriptors: [face(4)] }),
        make(deleted, { status: 'Deleted', faceEnrolled: true, faceDescriptors: [face(5)] })
    ]);
});
const call = async (path, options = {}, auth = token) => {
    const res = await fetch(base + path, { ...options, headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) } });
    return { code: res.status, ...(await res.json()) };
};
const scan = (userId, body = {}) => call('/fingerprint-checkin', { method: 'POST',
    body: JSON.stringify({ userId, clientId: 'face-test-client-' + String(++serial).padStart(8, '0'), ...body }) });
const back = async (userId, minutes) => {   // move the open check-in into the past
    const row = await Attendance.findOne({ userId }); const at = new Date(Date.now() - minutes * 60000);
    row.checkIn = at; row.shifts.at(-1).checkIn = at; row.shifts.at(-1).sessionStart = at; await row.save();
};

test('face templates need the kiosk token and return only this tenant\'s valid faces', async () => {
    assert.equal((await call('/face-templates', {}, null)).code, 401);
    assert.equal((await call('/face-templates', {}, 'e'.repeat(40))).code, 401);
    const { code, employees } = await call('/face-templates');
    assert.equal(code, 200);
    assert.deepEqual(employees.map(e => [e._id, e.faceDescriptors.length]).sort(), [[both, 2], [faceOnly, 1]]);
    assert.ok(employees.every(e => !('fingerprintTemplate' in e)));
});
test('face check-in then face check-out records the face source', async () => {
    assert.equal((await scan(faceOnly, { method: 'face' })).action, 'checkin');
    await back(faceOnly, 5);
    assert.equal((await scan(faceOnly, { method: 'face' })).action, 'checkout');
    const rows = await Attendance.find({ userId: faceOnly }).sort({ date: 1 }).lean();
    assert.equal(rows[0].shifts[0].checkInSource, 'face');
    assert.equal(rows.at(-1).shifts.at(-1).checkOutSource, 'face');
    assert.equal(rows.at(-1).markedByFace, true);
});
for (const [first, second] of [['fingerprint', 'face'], ['face', 'fingerprint']]) {
    test(first + ' in and ' + second + ' out are one shift', async () => {
        assert.equal((await scan(both, { method: first })).action, 'checkin');
        assert.equal((await scan(both, { method: second })).action, 'too_soon');   // same 1-minute rule
        await back(both, 5);
        assert.equal((await scan(both, { method: second })).action, 'checkout');
        assert.equal((await scan(both, { method: first })).action, 'too_soon');    // same 10-minute rule
        const rows = await Attendance.find({ userId: both }).sort({ date: 1 }).lean();
        assert.equal(rows[0].shifts[0].checkInSource, first);
        assert.equal(rows.at(-1).shifts.at(-1).checkOutSource, second);
    });
}
test('next action is IN, then OUT, then IN, and expired shifts are IN again', async () => {
    const next = async id => (await call('/fingerprint-next/' + id)).next;
    assert.equal((await call('/fingerprint-next/' + both, {}, null)).code, 401);
    assert.equal((await call('/fingerprint-next/' + foreign)).code, 404);
    assert.equal((await call('/fingerprint-next/bad')).code, 400);
    assert.equal(await next(both), 'checkin');
    await scan(both); assert.equal(await next(both), 'checkout');
    assert.equal(await next(both), 'checkout');                       // asking records nothing
    await back(both, 5); await scan(both, { method: 'face' });
    assert.equal(await next(both), 'checkin');
    await scan(faceOnly, { method: 'face' }); await back(faceOnly, 21 * 60);
    assert.equal(await next(faceOnly), 'checkin');
});
test('old kiosk requests without a method are still fingerprint scans', async () => {
    assert.equal((await scan(both)).action, 'checkin');
    const row = await Attendance.findOne({ userId: both }).lean();
    assert.equal(row.checkInSource, 'fingerprint'); assert.equal(row.markedByFace, false);
});
test('a method the employee is not enrolled for is refused', async () => {
    assert.equal((await scan(faceOnly)).code, 400);
    assert.equal((await scan(none, { method: 'face' })).code, 400);
    assert.equal((await scan(foreign, { method: 'face' })).code, 404);
    assert.equal((await scan(deleted, { method: 'face' })).code, 404);
    assert.equal((await scan(both, { method: 'other' })).code, 400);
    assert.equal(await Attendance.countDocuments(), 0);
});
test('offline face scans keep their real time, ignore repeats and survive later face removal', async () => {
    const at = new Date(Date.now() - 90 * 60000), clientId = 'offline-face-scan-0001';
    await User.updateOne({ _id: faceOnly }, { $set: { faceEnrolled: false, faceDescriptors: [] } });
    const body = { method: 'face', offline: true, scannedAt: at.toISOString(), clientId };
    assert.equal((await scan(faceOnly, body)).action, 'checkin');
    assert.equal((await scan(faceOnly, body)).action, 'duplicate');
    const row = await Attendance.findOne({ userId: faceOnly }).lean();
    assert.equal(+row.checkIn, +at); assert.equal(row.checkInSource, 'face');
});
