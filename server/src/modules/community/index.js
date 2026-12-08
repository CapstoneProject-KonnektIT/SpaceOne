const CommunityPost = require('./models/CommunityPost');
const CommunityComment = require('./models/CommunityComment');
const CommunityReport = require('./models/CommunityReport');
const communityService = require('./services/communityService');
const communityRoutes = require('./routes/communityRoutes');

module.exports = {
  CommunityPost,
  CommunityComment,
  CommunityReport,
  communityService,
  router: communityRoutes
};
