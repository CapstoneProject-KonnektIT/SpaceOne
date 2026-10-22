const Course = require('../models/Course');
const CourseModule = require('../models/CourseModule');
const Lesson = require('../models/Lesson');
const Enrollment = require('../models/Enrollment');
const CourseReview = require('../models/CourseReview');
const identityFacade = require('../../identity');

const generateSlug = (title) => {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `${base}-${suffix}`;
};

/**
 * Create a new course
 */
const createCourse = async (data, user, institutionHeaderId = null) => {
  const {
    title,
    description,
    category,
    level,
    scope = 'global',
    institutionId: bodyInstId,
    tags,
    thumbnail
  } = data;

  let targetInstitutionId = null;

  if (scope === 'institution') {
    targetInstitutionId = bodyInstId || institutionHeaderId;
    if (!targetInstitutionId) {
      const error = new Error('Institution ID is required for institution-scoped courses');
      error.statusCode = 400;
      throw error;
    }

    // Verify creator has instructor or admin privilege in that institution
    if (user.platformRole !== 'PLATFORM_ADMIN') {
      const membership = await identityFacade.getActiveMembership(user._id, targetInstitutionId);
      if (!membership || !['TEACHER', 'INSTITUTION_ADMIN'].includes(membership.role)) {
        const error = new Error('Only teachers or institution admins can create institution-scoped courses');
        error.statusCode = 403;
        throw error;
      }
    }
  }

  const slug = generateSlug(title);

  const course = await Course.create({
    title,
    slug,
    description: description || '',
    category: category || 'General',
    level: level || 'BEGINNER',
    scope,
    institutionId: targetInstitutionId,
    ownerId: user._id,
    instructors: [user._id],
    tags: Array.isArray(tags) ? tags : [],
    thumbnail: thumbnail || '',
    status: 'draft'
  });

  return course;
};

/**
 * List courses with filtering and institution scope enforcement
 */
const listCourses = async (query = {}, user = null, institutionHeaderId = null) => {
  const filter = {};

  // Status filter (learners only see published courses; owners/admins can see draft)
  if (query.status) {
    filter.status = query.status;
  } else if (!user || user.platformRole !== 'PLATFORM_ADMIN') {
    filter.status = 'published';
  }

  // Category & level filters
  if (query.category) filter.category = query.category;
  if (query.level) filter.level = query.level;

  // Search keyword
  if (query.q) {
    const searchRegex = new RegExp(query.q, 'i');
    filter.$or = [{ title: searchRegex }, { description: searchRegex }, { tags: searchRegex }];
  }

  // Scope & Tenancy resolution
  if (query.scope === 'global') {
    filter.scope = 'global';
  } else if (query.scope === 'institution') {
    const instId = query.institutionId || institutionHeaderId;
    if (instId) {
      filter.scope = 'institution';
      filter.institutionId = instId;
    } else {
      filter.scope = 'institution';
    }
  } else if (!query.scope) {
    // Return global courses + courses belonging to user's institutions
    let userInstitutionIds = [];
    if (user && user._id) {
      const memberships = await identityFacade.listMemberships(user._id);
      userInstitutionIds = memberships
        .filter((m) => m.status === 'ACTIVE' && m.institution)
        .map((m) => m.institution.id);
    }

    if (institutionHeaderId) {
      userInstitutionIds.push(institutionHeaderId);
    }

    filter.$or = [
      { scope: 'global' },
      { scope: 'institution', institutionId: { $in: userInstitutionIds } }
    ];
  }

  const page = parseInt(query.page, 10) || 1;
  const limit = parseInt(query.limit, 10) || 20;
  const skip = (page - 1) * limit;

  const [courses, total] = await Promise.all([
    Course.find(filter)
      .populate('ownerId', 'name email avatarUrl')
      .populate('institutionId', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Course.countDocuments(filter)
  ]);

  return {
    courses,
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  };
};

/**
 * Get single course detail with modules & lessons
 */
const getCourseById = async (courseId, user = null) => {
  const course = await Course.findById(courseId)
    .populate('ownerId', 'name email avatarUrl')
    .populate('instructors', 'name email avatarUrl')
    .populate('institutionId', 'name slug');

  if (!course) {
    const error = new Error('Course not found');
    error.statusCode = 404;
    throw error;
  }

  // Institution scope check: learner must have active membership in this institution
  if (course.scope === 'institution' && course.institutionId) {
    const instId = course.institutionId._id || course.institutionId;
    const isPlatformAdmin = user && user.platformRole === 'PLATFORM_ADMIN';
    const isOwner = user && course.ownerId._id && course.ownerId._id.toString() === user._id.toString();

    if (!isPlatformAdmin && !isOwner) {
      if (!user) {
        const error = new Error('Authentication required to view institution course');
        error.statusCode = 401;
        throw error;
      }
      const membership = await identityFacade.getActiveMembership(user._id, instId);
      if (!membership) {
        const error = new Error('You must be an active member of this institution to view this course');
        error.statusCode = 403;
        throw error;
      }
    }
  }

  // Fetch modules and lessons
  const modules = await CourseModule.find({ courseId: course._id }).sort({ order: 1 });
  const moduleIds = modules.map((m) => m._id);
  const lessons = await Lesson.find({ moduleId: { $in: moduleIds } }).sort({ order: 1 });

  // Map lessons into modules
  const modulesWithLessons = modules.map((mod) => {
    const modObj = mod.toObject();
    modObj.lessons = lessons.filter((l) => l.moduleId.toString() === mod._id.toString());
    return modObj;
  });

  const courseObj = course.toObject();
  courseObj.modules = modulesWithLessons;

  return courseObj;
};

/**
 * Update course details or lifecycle status
 */
const updateCourse = async (courseId, updates, user) => {
  const course = await Course.findById(courseId);
  if (!course) {
    const error = new Error('Course not found');
    error.statusCode = 404;
    throw error;
  }

  const isOwner = course.ownerId.toString() === user._id.toString();
  const isInstructor = course.instructors.some((inst) => inst.toString() === user._id.toString());
  const isPlatformAdmin = user.platformRole === 'PLATFORM_ADMIN';

  if (!isOwner && !isInstructor && !isPlatformAdmin) {
    const error = new Error('Not authorized to update this course');
    error.statusCode = 403;
    throw error;
  }

  const allowedFields = [
    'title',
    'description',
    'category',
    'level',
    'status',
    'tags',
    'thumbnail'
  ];

  allowedFields.forEach((field) => {
    if (updates[field] !== undefined) {
      course[field] = updates[field];
    }
  });

  await course.save();
  return course;
};

/**
 * Add a module to a course
 */
const addModule = async (courseId, moduleData, user) => {
  const course = await Course.findById(courseId);
  if (!course) {
    const error = new Error('Course not found');
    error.statusCode = 404;
    throw error;
  }

  const isOwner = course.ownerId.toString() === user._id.toString();
  const isInstructor = course.instructors.some((inst) => inst.toString() === user._id.toString());
  const isPlatformAdmin = user.platformRole === 'PLATFORM_ADMIN';

  if (!isOwner && !isInstructor && !isPlatformAdmin) {
    const error = new Error('Not authorized to add modules to this course');
    error.statusCode = 403;
    throw error;
  }

  let order = moduleData.order;
  if (!order) {
    const lastModule = await CourseModule.findOne({ courseId }).sort({ order: -1 });
    order = lastModule ? lastModule.order + 1 : 1;
  }

  const newModule = await CourseModule.create({
    courseId,
    title: moduleData.title,
    description: moduleData.description || '',
    order
  });

  return newModule;
};

/**
 * Add or update course review and recalculate aggregate ratings
 */
const addReview = async (courseId, userId, { rating, comment }) => {
  // Check if user is enrolled
  const enrollment = await Enrollment.findOne({ courseId, userId });
  if (!enrollment) {
    const error = new Error('You must be enrolled in this course to leave a review');
    error.statusCode = 403;
    throw error;
  }

  const review = await CourseReview.findOneAndUpdate(
    { courseId, userId },
    { rating, comment: comment || '' },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  // Recalculate average rating
  const reviews = await CourseReview.find({ courseId });
  const ratingsCount = reviews.length;
  const averageRating =
    ratingsCount > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / ratingsCount).toFixed(2))
      : 0;

  await Course.findByIdAndUpdate(courseId, { averageRating, ratingsCount });

  return review;
};

module.exports = {
  createCourse,
  listCourses,
  getCourseById,
  updateCourse,
  addModule,
  addReview
};
