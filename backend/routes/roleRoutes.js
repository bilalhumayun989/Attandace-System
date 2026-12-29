const express = require('express');
const router = express.Router();
const { protect, admin } = require('../middleware/authMiddleware');
const { listRoles, saveRole, createRoleUser, deleteRole, updateAssignments, updateRoleUser, deleteRoleUser } = require('../controllers/roleController');

router.use(protect, admin);
router.get('/', listRoles);
router.post('/', saveRole);
router.post('/users', createRoleUser);
router.put('/users/:userId', updateRoleUser);
router.delete('/users/:userId', deleteRoleUser);
router.put('/:roleId/assignments', updateAssignments);
router.delete('/:roleId', deleteRole);
module.exports = router;
