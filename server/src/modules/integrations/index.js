const integrationRoutes = require('./routes/integrationRoutes');
const models = require('./models');
const continuousImprovementService = require('./services/continuousImprovementService');

module.exports = {
  router: integrationRoutes,
  models,
  continuousImprovementService
};
