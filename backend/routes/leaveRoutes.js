const express = require('express');
const router = express.Router();
const { getFilteredEmployees, bulkUpdateEmployees } = require('../controllers/leaveController');
const { protect, admin, requirePermission } = require('../middleware/authMiddleware');

// Get employees with optional attendance filters
router.post('/filter', protect, admin, requirePermission('leaves', 'view'), getFilteredEmployees);

// Bulk update employee leave and salary rules
router.put('/bulk-update', protect, admin, requirePermission('leaves', 'approve'), bulkUpdateEmployees);

module.exports = router;
