const express = require('express');
const router = express.Router();
const {
    checkIn,
    checkOut,
    overtimeIn,
    overtimeOut,
    getAttendanceStatus,
    getStats,
    getAllAttendance,
    getUserAttendanceHistory,
    getMyAttendanceHistory,
    approveOvertime,
    triggerManualReport,
    enrollFace,
    getFaceDescriptors,
    faceCheckIn,
    addCustomAttendance,
    unenrollFace,
    unenrollAllFaces
} = require('../controllers/attendanceController');
const { protect, admin, requirePermission } = require('../middleware/authMiddleware');

// Public Face Recognition routes
router.get('/face-descriptors', getFaceDescriptors); // No auth
router.post('/face-checkin', faceCheckIn); // No auth

router.use(protect); // All attendance routes below are protected

// Employee routes
router.post('/checkin', checkIn);
router.post('/checkout', checkOut);
router.post('/overtime-in', overtimeIn);
router.post('/overtime-out', overtimeOut);
router.get('/status', getAttendanceStatus);
router.get('/stats', getStats);
router.get('/my-history', getMyAttendanceHistory);


const { getBiometricUsers, removeBiometrics } = require('../controllers/biometricController');

// Admin routes
router.get('/biometrics/users', admin, getBiometricUsers);
router.delete('/biometrics', admin, requirePermission('biometrics', 'remove'), removeBiometrics);
router.get('/', admin, requirePermission('attendance', 'view'), getAllAttendance);
router.get('/user/:userId', admin, requirePermission('attendance', 'view'), getUserAttendanceHistory);
router.post('/report/send', admin, requirePermission('attendance', 'view'), triggerManualReport);
router.put('/overtime/approve/:id', admin, requirePermission('attendance', 'edit'), approveOvertime);
router.post('/custom', admin, requirePermission('attendance', 'addCustomAttendance'), addCustomAttendance);

// Face Recognition routes
router.post('/enroll-face', admin, enrollFace);
router.delete('/enroll-face-all', admin, unenrollAllFaces);
router.delete('/enroll-face/:userId', admin, unenrollFace);

module.exports = router;

