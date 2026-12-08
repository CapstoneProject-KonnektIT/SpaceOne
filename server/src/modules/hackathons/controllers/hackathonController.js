const hackathonService = require('../services/hackathonService');

const getIp = (req) =>
  req.ip || req.headers['x-forwarded-for'] || req.connection?.remoteAddress || '';

const listHackathons = async (req, res, next) => {
  try {
    const data = await hackathonService.listHackathons({ actor: req.user, query: req.query });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getHackathonDetail = async (req, res, next) => {
  try {
    const data = await hackathonService.getHackathonDetail({
      hackathonId: req.params.hackathonId,
      actor: req.user
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const createHackathon = async (req, res, next) => {
  try {
    const hackathon = await hackathonService.createHackathon({
      actor: req.user,
      payload: req.body || {}
    });
    res.status(201).json({ success: true, data: { hackathon } });
  } catch (err) {
    next(err);
  }
};

const updateHackathon = async (req, res, next) => {
  try {
    const hackathon = await hackathonService.updateHackathon({
      hackathonId: req.params.hackathonId,
      actor: req.user,
      payload: req.body || {}
    });
    res.status(200).json({ success: true, data: { hackathon } });
  } catch (err) {
    next(err);
  }
};

const createTeam = async (req, res, next) => {
  try {
    const team = await hackathonService.createTeam({
      hackathonId: req.params.hackathonId,
      actor: req.user,
      payload: req.body || {}
    });
    res.status(201).json({ success: true, data: { team } });
  } catch (err) {
    next(err);
  }
};

const joinTeam = async (req, res, next) => {
  try {
    const team = await hackathonService.joinTeam({
      hackathonId: req.params.hackathonId,
      actor: req.user,
      inviteCode: req.body?.inviteCode
    });
    res.status(200).json({ success: true, data: { team } });
  } catch (err) {
    next(err);
  }
};

const submitProject = async (req, res, next) => {
  try {
    const submission = await hackathonService.submitProject({
      hackathonId: req.params.hackathonId,
      actor: req.user,
      payload: req.body || {}
    });
    res.status(201).json({ success: true, data: { submission } });
  } catch (err) {
    next(err);
  }
};

const scoreSubmission = async (req, res, next) => {
  try {
    const submission = await hackathonService.scoreSubmission({
      hackathonId: req.params.hackathonId,
      submissionId: req.params.submissionId,
      actor: req.user,
      payload: req.body || {},
      ipAddress: getIp(req)
    });
    res.status(200).json({ success: true, data: { submission } });
  } catch (err) {
    next(err);
  }
};

const postAnnouncement = async (req, res, next) => {
  try {
    const data = await hackathonService.postAnnouncement({
      hackathonId: req.params.hackathonId,
      actor: req.user,
      payload: req.body || {},
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listHackathons,
  getHackathonDetail,
  createHackathon,
  updateHackathon,
  createTeam,
  joinTeam,
  submitProject,
  scoreSubmission,
  postAnnouncement
};
