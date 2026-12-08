const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const hackathonController = require('../controllers/hackathonController');

router.use(authenticate);

router.get('/', hackathonController.listHackathons);
router.post('/', hackathonController.createHackathon);
router.get('/:hackathonId', validateObjectId('hackathonId'), hackathonController.getHackathonDetail);
router.patch('/:hackathonId', validateObjectId('hackathonId'), hackathonController.updateHackathon);
router.post('/:hackathonId/teams', validateObjectId('hackathonId'), hackathonController.createTeam);
router.post('/:hackathonId/teams/join', validateObjectId('hackathonId'), hackathonController.joinTeam);
router.post('/:hackathonId/submissions', validateObjectId('hackathonId'), hackathonController.submitProject);
router.post(
  '/:hackathonId/submissions/:submissionId/score',
  validateObjectId('hackathonId'),
  validateObjectId('submissionId'),
  hackathonController.scoreSubmission
);
router.post('/:hackathonId/announcements', validateObjectId('hackathonId'), hackathonController.postAnnouncement);

module.exports = router;
