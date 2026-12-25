/**
 * Search routes for querying posts and users.
 * @module routes/search
 */
const express = require('express');
const router = express.Router();
const { search } = require('../controllers/searchController');

router.get('/', search);

module.exports = router;
