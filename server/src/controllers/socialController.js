/**
 * Social controller handling follows, likes, bookmarks, and comments.
 */
const mongoose = require('mongoose');
const Follow = require('../models/Follow');
const Like = require('../models/Like');
const Bookmark = require('../models/Bookmark');
const Comment = require('../models/Comment');
const User = require('../models/User');
const Post = require('../models/Post');
const createNotification = require('../utils/createNotification');

// ==================== FOLLOW ====================

// @desc    Follow a user
// @route   POST /api/social/follow/:userId
/**
 * Follow another user and emit a follow notification.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
const followUser = async (req, res) => {
  try {
    const targetUserId = req.params.userId;

    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    if (targetUserId === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot follow yourself' });
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    const existing = await Follow.findOne({
      follower: req.user._id,
      following: targetUserId,
    });

    if (existing) {
      return res.status(200).json({ message: 'Already following this user', following: true });
    }

    await Follow.create({
      follower: req.user._id,
      following: targetUserId,
    });

    // Update counts
    await User.findByIdAndUpdate(req.user._id, { $inc: { followingCount: 1 } });
    await User.findByIdAndUpdate(targetUserId, { $inc: { followersCount: 1 } });

    try {
      const io = req.app.get('io') || global.io;
      await createNotification({
        recipientId: targetUserId,
        senderId: req.user._id,
        type: 'follow',
        message: `${req.user.name || 'Someone'} started following you`,
        io,
      });
    } catch (notifErr) {
      console.warn('Follow notification delivery error:', notifErr.message);
    }

    res.status(200).json({ message: 'Followed successfully', following: true });
  } catch (error) {
    console.error('Follow error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Unfollow a user
// @route   DELETE /api/social/follow/:userId
/**
 * Unfollow a user and update follower counts.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
const unfollowUser = async (req, res) => {
  try {
    const targetUserId = req.params.userId;

    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const follow = await Follow.findOneAndDelete({
      follower: req.user._id,
      following: targetUserId,
    });

    if (!follow) {
      return res.status(200).json({ message: 'Not following this user', following: false });
    }

    await User.findByIdAndUpdate(req.user._id, { $inc: { followingCount: -1 } });
    await User.findByIdAndUpdate(targetUserId, { $inc: { followersCount: -1 } });

    res.status(200).json({ message: 'Unfollowed successfully', following: false });
  } catch (error) {
    console.error('Unfollow error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// ==================== LIKE ====================

// @desc    Like a post
// @route   POST /api/social/like/:postId
/**
 * Like a post and notify the author.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
const likePost = async (req, res) => {
  try {
    const postId = req.params.postId;

    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }

    const post = await Post.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const existing = await Like.findOne({ user: req.user._id, post: postId });
    if (existing) {
      return res.status(200).json({ message: 'Already liked', liked: true });
    }

    try {
      await Like.create({ user: req.user._id, post: postId });
      await Post.findByIdAndUpdate(postId, { $inc: { likesCount: 1 } });
    } catch (dbErr) {
      if (dbErr.code === 11000) {
        return res.status(200).json({ message: 'Already liked', liked: true });
      }
      throw dbErr;
    }

    try {
      if (post.author && post.author.toString() !== req.user._id.toString()) {
        const io = req.app.get('io') || global.io;
        await createNotification({
          recipientId: post.author,
          senderId: req.user._id,
          type: 'like',
          postId,
          message: `${req.user.name || 'Someone'} liked your post`,
          io,
        });
      }
    } catch (notifErr) {
      console.warn('Like notification delivery error:', notifErr.message);
    }

    res.status(200).json({ message: 'Post liked', liked: true });
  } catch (error) {
    console.error('Like error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Unlike a post
// @route   DELETE /api/social/like/:postId
/**
 * Remove a user's like from a post and decrement the like counter.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
const unlikePost = async (req, res) => {
  try {
    const postId = req.params.postId;

    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }

    const like = await Like.findOneAndDelete({
      user: req.user._id,
      post: postId,
    });

    if (!like) {
      return res.status(200).json({ message: 'Post not liked', liked: false });
    }

    await Post.findByIdAndUpdate(postId, { $inc: { likesCount: -1 } });

    res.status(200).json({ message: 'Post unliked', liked: false });
  } catch (error) {
    console.error('Unlike error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// ==================== BOOKMARK ====================

// @desc    Bookmark a post
// @route   POST /api/social/bookmark/:postId
/**
 * Bookmark a post for the authenticated user.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
const bookmarkPost = async (req, res) => {
  try {
    const postId = req.params.postId;

    const post = await Post.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const existing = await Bookmark.findOne({
      user: req.user._id,
      post: postId,
    });
    if (existing) {
      return res.status(200).json({ message: 'Already bookmarked', bookmarked: true });
    }

    await Bookmark.create({ user: req.user._id, post: postId });

    res.status(200).json({ message: 'Post bookmarked', bookmarked: true });
  } catch (error) {
    console.error('Bookmark error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Remove bookmark
// @route   DELETE /api/social/bookmark/:postId
/**
 * Remove a post from the authenticated user's bookmarks.
 */
const removeBookmark = async (req, res) => {
  try {
    const postId = req.params.postId;

    const bookmark = await Bookmark.findOneAndDelete({
      user: req.user._id,
      post: postId,
    });

    if (!bookmark) {
      return res.status(200).json({ message: 'Bookmark not found', bookmarked: false });
    }

    res.status(200).json({ message: 'Bookmark removed', bookmarked: false });
  } catch (error) {
    console.error('Remove bookmark error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// ==================== COMMENT ====================

// @desc    Add a comment
// @route   POST /api/social/comment/:postId
/**
 * Add a comment or reply to a post and notify the relevant user.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
const addComment = async (req, res) => {
  try {
    const { content, parentCommentId } = req.body;
    const postId = req.params.postId;

    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Comment cannot be empty' });
    }

    const post = await Post.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const comment = await Comment.create({
      post: postId,
      author: req.user._id,
      content: content.trim(),
      parentComment: parentCommentId || null,
    });

    await Post.findByIdAndUpdate(postId, { $inc: { commentsCount: 1 } });

    const populated = await Comment.findById(comment._id).populate(
      'author',
      'name avatarUrl'
    );

    try {
      if (post.author && post.author.toString() !== req.user._id.toString()) {
        const io = req.app.get('io') || global.io;
        await createNotification({
          recipientId: post.author,
          senderId: req.user._id,
          type: 'comment',
          postId,
          message: `${req.user.name || 'Someone'} commented on your post`,
          io,
        });
      }
    } catch (notifErr) {
      console.warn('Comment notification delivery error:', notifErr.message);
    }

    res.status(201).json(populated);
  } catch (error) {
    console.error('Add comment error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get comments for a post
// @route   GET /api/social/comments/:postId
/**
 * Fetch all comments for a given post ID ordered chronologically.
 */
const getComments = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.postId)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }
    const comments = await Comment.find({ post: req.params.postId })
      .populate('author', 'name avatarUrl')
      .sort({ createdAt: 1 });

    res.status(200).json(comments);
  } catch (error) {
    console.error('Get comments error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Delete a comment
// @route   DELETE /api/social/comment/:commentId
/**
 * Delete a comment authored by the current user and decrement the post comment count.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
const deleteComment = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.commentId)) {
      return res.status(400).json({ message: 'Invalid comment ID' });
    }
    const comment = await Comment.findById(req.params.commentId);

    if (!comment) {
      return res.status(404).json({ message: 'Comment not found' });
    }

    if (comment.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    await comment.deleteOne();
    await Post.findByIdAndUpdate(comment.post, { $inc: { commentsCount: -1 } });

    res.status(200).json({ message: 'Comment deleted' });
  } catch (error) {
    console.error('Delete comment error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  followUser,
  unfollowUser,
  likePost,
  unlikePost,
  bookmarkPost,
  removeBookmark,
  addComment,
  getComments,
  deleteComment,
};
