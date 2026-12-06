'use strict';

const multer = require('multer');
const ApiError = require('../utils/ApiError');
const config = require('../config/env');
const { detectImageType } = require('../utils/imageType');

const maxMb = Math.round((config.cloudinary.maxAvatarBytes / (1024 * 1024)) * 10) / 10;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.cloudinary.maxAvatarBytes, files: 1, fields: 5 },
  fileFilter: (_req, file, cb) => {
    const type = file.mimetype || '';
    if (type.startsWith('image/') || type === 'application/octet-stream') return cb(null, true);
    return cb(new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Only JPEG, PNG or WebP images are allowed'));
  },
});

function handleAvatarUpload(req, res, next, required) {
  upload.single('avatar')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new ApiError(413, 'FILE_TOO_LARGE', `Image must be ${maxMb} MB or smaller`));
        }
        return next(ApiError.badRequest('Upload the image in a single form field named "avatar"'));
      }
      return next(err);
    }
    if (required && !req.file) {
      return next(ApiError.validation([{ field: 'avatar', message: 'An image file is required (form field "avatar")' }]));
    }
    if (!req.file) return next();
    if (!detectImageType(req.file.buffer)) {
      return next(new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Only JPEG, PNG or WebP images are allowed'));
    }
    return next();
  });
}

function avatarUpload(req, res, next) {
  return handleAvatarUpload(req, res, next, true);
}

function optionalAvatarUpload(req, res, next) {
  return handleAvatarUpload(
    req,
    res,
    next,
    Boolean(req.is('multipart/form-data')),
  );
}

module.exports = { avatarUpload, optionalAvatarUpload };
