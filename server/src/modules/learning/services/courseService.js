const Course = require('../models/Course');
const CourseModule = require('../models/CourseModule');
const Lesson = require('../models/Lesson');
const Enrollment = require('../models/Enrollment');
const LearningProgress = require('../models/LearningProgress');
const CourseReview = require('../models/CourseReview');
const identityFacade = require('../../identity');
const departmentService = require('../../identity/services/departmentService');
const {
  isPlatformAdmin,
  assertCreatorPrivilege,
  assertCourseWritePermission,
  getUserActiveInstitutionIds,
  resolveAuthorizedInstitutionListFilter,
  resolveUnpublishedListFilter,
  assertCanReadLearningResource
} = require('../utils/learningAuth');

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
    departmentId = null,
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
  }

  await assertCreatorPrivilege(user, scope, targetInstitutionId, 'courses');

  let resolvedDepartmentId = null;
  if (departmentId) {
    await departmentService.assertDepartmentInInstitution(departmentId, targetInstitutionId);
    resolvedDepartmentId = departmentId;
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
    departmentId: resolvedDepartmentId,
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
  const andConditions = [];

  // Status filter (learners only see published courses; instructors/admins can view drafts they own/manage)
  if (query.status !== undefined) {
    const unpublishedCondition = await resolveUnpublishedListFilter(user, query.status);
    filter.status = query.status;
    if (unpublishedCondition) {
      andConditions.push(unpublishedCondition);
    }
  } else if (!isPlatformAdmin(user)) {
    filter.status = 'published';
  }

  // Category & level filters
  if (query.category) filter.category = query.category;
  if (query.level) filter.level = query.level;

  // Search keyword
  if (query.q) {
    const searchRegex = new RegExp(query.q, 'i');
    andConditions.push({ $or: [{ title: searchRegex }, { description: searchRegex }, { tags: searchRegex }] });
  }

  // Scope & Tenancy resolution
  if (query.scope === 'global') {
    filter.scope = 'global';
  } else if (query.scope === 'institution') {
    filter.scope = 'institution';
    const authorizedInst = await resolveAuthorizedInstitutionListFilter(
      user,
      query.institutionId || institutionHeaderId
    );
    if (Array.isArray(authorizedInst)) {
      filter.institutionId = { $in: authorizedInst };
    } else if (authorizedInst) {
      filter.institutionId = authorizedInst;
    }
  } else if (!query.scope && !isPlatformAdmin(user)) {
    // Return global courses + courses belonging to user's active institutions
    const userInstitutionIds = await getUserActiveInstitutionIds(user);
    andConditions.push({
      $or: [
        { scope: 'global' },
        { scope: 'institution', institutionId: { $in: userInstitutionIds } }
      ]
    });
  }

  if (andConditions.length > 0) {
    filter.$and = andConditions;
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

  let enrichedCourses = courses;

  if (user && user._id && courses.length > 0) {
    const courseIds = courses.map((c) => c._id);
    const [enrollments, progressDocs] = await Promise.all([
      Enrollment.find({ userId: user._id, courseId: { $in: courseIds } })
        .select('courseId enrolledAt status')
        .lean(),
      LearningProgress.find({ userId: user._id, courseId: { $in: courseIds } })
        .select('courseId percent completedLessonIds')
        .lean()
    ]);

    const enrollmentMap = new Map(
      enrollments.map((enr) => [enr.courseId.toString(), enr])
    );
    const progressMap = new Map(
      progressDocs.map((prog) => [prog.courseId.toString(), prog])
    );

    enrichedCourses = courses.map((courseDoc) => {
      const obj = courseDoc.toObject();
      const cid = courseDoc._id.toString();
      const enr = enrollmentMap.get(cid);
      if (enr) {
        const prog = progressMap.get(cid);
        obj.myProgress = {
          enrolled: true,
          percent: Number(prog?.percent) || 0,
          completedCount: Array.isArray(prog?.completedLessonIds)
            ? prog.completedLessonIds.length
            : 0,
          enrolledAt: enr.enrolledAt || null
        };
      } else {
        obj.myProgress = null;
      }
      return obj;
    });
  }

  return {
    courses: enrichedCourses,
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

  await assertCanReadLearningResource(course, user, 'course');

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
  await assertCourseWritePermission(course, user, 'Not authorized to update this course');

  const allowedFields = [
    'title',
    'description',
    'category',
    'level',
    'status',
    'tags',
    'thumbnail'
  ];

  if (updates.departmentId !== undefined) {
    if (!updates.departmentId) {
      course.departmentId = null;
    } else {
      await departmentService.assertDepartmentInInstitution(
        updates.departmentId,
        course.scope === 'institution' ? course.institutionId : null
      );
      course.departmentId = updates.departmentId;
    }
  }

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
  await assertCourseWritePermission(course, user, 'Not authorized to add modules to this course');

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
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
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
