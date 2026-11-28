"use strict";

const { v2: cloudinary } = require("cloudinary");
const config = require("../config/env");
const ApiError = require("../utils/ApiError");

let configured = false;

function client() {
  const c = config.cloudinary;
  if (!c.isConfigured) {
    throw new ApiError(
      503,
      "IMAGE_STORAGE_UNAVAILABLE",
      "Image uploads are not configured on the server",
    );
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: c.cloudName,
      api_key: c.apiKey,
      api_secret: c.apiSecret,
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
}

const publicId = (userId) => `user_${userId}`;
const fullPublicId = (userId) =>
  `${config.cloudinary.avatarFolder}/${publicId(userId)}`;

function mapUploadError(err) {
  const status = err && (err.http_code || err.status);
  if (status === 401 || status === 403) {
    console.error(`[cloudinary] request rejected (${status}): ${err.message}`);
    return new ApiError(
      503,
      "IMAGE_STORAGE_UNAVAILABLE",
      "Image storage is temporarily unavailable",
    );
  }
  if (status === 400) {
    return ApiError.badRequest(
      "The image could not be processed. Try a different photo.",
    );
  }
  if (!config.isTest)
    console.error("[cloudinary]", (err && err.message) || err);
  return new ApiError(
    502,
    "IMAGE_UPLOAD_FAILED",
    "Could not upload the image. Please try again.",
  );
}

function uploadAvatar(buffer, userId) {
  const c = client();
  return new Promise((resolve, reject) => {
    const stream = c.uploader.upload_stream(
      {
        folder: config.cloudinary.avatarFolder,
        public_id: publicId(userId),
        overwrite: true,
        invalidate: true,
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
        transformation: [
          { width: 512, height: 512, crop: "fill", gravity: "face" },
          { quality: "auto" },
        ],
      },
      (err, result) => {
        if (err || !result) return reject(mapUploadError(err));
        return resolve({ url: result.secure_url, publicId: result.public_id });
      },
    );
    stream.end(buffer);
  });
}

async function deleteAvatar(userId) {
  const c = client();
  await c.uploader.destroy(fullPublicId(userId), {
    resource_type: "image",
    invalidate: true,
  });
}

module.exports = { uploadAvatar, deleteAvatar };
