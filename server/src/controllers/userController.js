/**
 * User controller handling public profile retrieval and profile updates.
 */
const mongoose = require('mongoose');
const User = require('../models/User');
const Follow = require('../models/Follow');

// @desc    Get user profile by ID
// @route   GET /api/users/:id
// @access  Public
/**
 * Fetch a user's public profile and follower/following counts.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
const getUserProfile = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const user = await User.findById(req.params.id).select(
      '-passwordHash -googleId'
    );

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    let isFollowing = false;
    if (req.user) {
      const followExists = await Follow.exists({
        follower: req.user._id,
        following: user._id,
      });
      isFollowing = !!followExists;
    }

    const userObj = user.toObject();
    userObj.isFollowing = isFollowing;

    res.status(200).json(userObj);
  } catch (error) {
    console.error('Get profile error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update my profile
// @route   PUT /api/users/me
// @access  Private
/**
 * Update the authenticated user's profile fields.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
const updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { name, bio, avatarUrl, links } = req.body;

    if (name) user.name = name;
    if (bio !== undefined) user.bio = bio;
    if (avatarUrl !== undefined) user.avatarUrl = avatarUrl;
    if (links) user.links = links;

    const updatedUser = await user.save();

    res.status(200).json({
      _id: updatedUser._id,
      name: updatedUser.name,
      email: updatedUser.email,
      avatarUrl: updatedUser.avatarUrl,
      bio: updatedUser.bio,
      links: updatedUser.links,
      followersCount: updatedUser.followersCount,
      followingCount: updatedUser.followingCount,
      reputationScore: updatedUser.reputationScore,
      createdAt: updatedUser.createdAt,
    });
  } catch (error) {
    console.error('Update profile error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  getUserProfile,
  updateProfile,
};
