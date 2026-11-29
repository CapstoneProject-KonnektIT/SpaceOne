const Notification = require('./models/Notification');
const notificationService = require('./services/notificationService');
const notificationRoutes = require('./routes/notificationRoutes');

module.exports = {
  Notification,
  notificationService,
  router: notificationRoutes
};
