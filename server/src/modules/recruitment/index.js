const router = require('./routes/recruitmentRoutes');
const adminRouter = require('./routes/adminRecruitmentRoutes');
const models = require('./models');

module.exports = {
  router,
  adminRouter,
  models
};
