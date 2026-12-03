const Notification = require('./models/Notification');
const notificationService = require('./services/notificationService');
const notificationRoutes = require('./routes/notificationRoutes');
const emailService = require('./services/emailService');
const emailTemplates = require('./templates');

module.exports = {
  Notification,
  notificationService,
  emailService,
  emailTemplates,
  router: notificationRoutes
};
