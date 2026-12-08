const Notification = require('./models/Notification');
const NotificationDispatch = require('./models/NotificationDispatch');
const notificationService = require('./services/notificationService');
const notificationRoutes = require('./routes/notificationRoutes');
const emailService = require('./services/emailService');
const emailTemplates = require('./templates');

module.exports = {
  Notification,
  NotificationDispatch,
  notificationService,
  emailService,
  emailTemplates,
  router: notificationRoutes
};
