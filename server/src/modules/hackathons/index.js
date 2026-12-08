const Hackathon = require('./models/Hackathon');
const HackathonTeam = require('./models/HackathonTeam');
const HackathonSubmission = require('./models/HackathonSubmission');
const hackathonService = require('./services/hackathonService');
const hackathonRoutes = require('./routes/hackathonRoutes');

module.exports = {
  Hackathon,
  HackathonTeam,
  HackathonSubmission,
  hackathonService,
  router: hackathonRoutes
};
