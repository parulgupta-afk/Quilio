/**
 * Multer middleware for in-memory image upload validation (5MB limit).
 */
const multer = require('multer');
const path = require('path');

// Store file in memory so we can upload directly to Cloudinary
const storage = multer.memoryStorage();

/**
 * Validate uploaded image file extensions and MIME types.
 * @param {import('express').Request} req
 * @param {Express.Multer.File} file
 * @param {import('multer').FileFilterCallback} cb
 * @returns {void}
 */
const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|gif|webp/;
  const extname = allowedTypes.test(
    path.extname(file.originalname).toLowerCase()
  );
  const mimetype = allowedTypes.test(file.mimetype);

  if (extname && mimetype) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed (jpeg, jpg, png, gif, webp)'));
  }
};

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter,
});

module.exports = upload;
