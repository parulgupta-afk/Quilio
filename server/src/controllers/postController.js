/**
 * Post controller handling CRUD, forking, revisions, and version restoration.
 */
const mongoose = require('mongoose');
const Post = require('../models/Post');
const PostRevision = require('../models/PostRevision');
const Like = require('../models/Like');
const Bookmark = require('../models/Bookmark');
const { processPostEmbeddings } = require('../services/embeddingPipeline');

/**
 * Generate a URL-safe unique slug from a post title.
 * @param {string} title
 * @returns {string}
 */
function makeSlug(title) {
  return (
    String(title || 'post')
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim() +
    '-' +
    Date.now().toString(36)
  );
}

// @desc    Create a new post
// @route   POST /api/posts
/**
 * Create a new post, record its initial revision, and optionally queue embeddings.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
const createPost = async (req, res) => {
  try {
    const { title, content, coverImageUrl, tags, status } = req.body;

    if (!title || !content) {
      return res.status(400).json({ message: 'Title and content are required' });
    }

    const post = await Post.create({
      author: req.user._id,
      title,
      content,
      coverImageUrl: coverImageUrl || '',
      tags: tags || [],
      status: status || 'draft',
    });

    if (post.status === 'published') {
      Promise.resolve(processPostEmbeddings(post._id, post.content)).catch((e) =>
        console.warn('Embedding pipeline error:', e.message)
      );
    }

    const populatedPost = await Post.findById(post._id).populate(
      'author',
      'name avatarUrl'
    );

    res.status(201).json(populatedPost);
  } catch (error) {
    console.error('Create post error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get all published posts (feed)
// @route   GET /api/posts
/**
 * Fetch paginated published posts with optional tag, author, or sort filters.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
const getPosts = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const posts = await Post.find({ status: 'published' })
      .populate('author', 'name avatarUrl')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Post.countDocuments({ status: 'published' });

    let finalPosts = posts;
    if (req.user && posts.length > 0) {
      const postIds = posts.map((p) => p._id);
      const [userLikes, userBookmarks] = await Promise.all([
        Like.find({ user: req.user._id, post: { $in: postIds } }).select('post'),
        Bookmark.find({ user: req.user._id, post: { $in: postIds } }).select('post'),
      ]);
      const likedSet = new Set(userLikes.map((l) => l.post.toString()));
      const bookmarkedSet = new Set(userBookmarks.map((b) => b.post.toString()));
      finalPosts = posts.map((p) => {
        const obj = p.toObject();
        obj.isLiked = likedSet.has(p._id.toString());
        obj.isBookmarked = bookmarkedSet.has(p._id.toString());
        return obj;
      });
    }

    res.status(200).json({
      posts: finalPosts,
      page,
      pages: Math.ceil(total / limit) || 1,
      total,
    });
  } catch (error) {
    console.error('Get posts error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get single post by slug (or id fallback)
// @route   GET /api/posts/:slug
/**
 * Fetch a single post by slug, including author info and user interaction state.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
const getPostBySlug = async (req, res) => {
  try {
    const raw = decodeURIComponent(req.params.slug || '').trim();

    let post = await Post.findOne({ slug: raw }).populate(
      'author',
      'name avatarUrl bio'
    );

    if (!post && /^[a-f0-9]{24}$/i.test(raw)) {
      post = await Post.findById(raw).populate('author', 'name avatarUrl bio');
    }

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    if (!post.slug) {
      post.slug = makeSlug(post.title);
    }

    post.viewsCount = (post.viewsCount || 0) + 1;
    await post.save();

    let isLiked = false;
    let isBookmarked = false;
    if (req.user) {
      const [likeExists, bookmarkExists] = await Promise.all([
        Like.exists({ user: req.user._id, post: post._id }),
        Bookmark.exists({ user: req.user._id, post: post._id }),
      ]);
      isLiked = !!likeExists;
      isBookmarked = !!bookmarkExists;
    }

    const postObj = post.toObject();
    postObj.isLiked = isLiked;
    postObj.isBookmarked = isBookmarked;

    res.status(200).json(postObj);
  } catch (error) {
    console.error('Get post error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get my posts (published + drafts)
// @route   GET /api/posts/me/all
/**
 * Fetch all posts (drafts and published) authored by the authenticated user.
 */
const getMyPosts = async (req, res) => {
  try {
    const posts = await Post.find({ author: req.user._id })
      .sort({ updatedAt: -1 })
      .populate('author', 'name avatarUrl');

    res.status(200).json(posts);
  } catch (error) {
    console.error('Get my posts error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get published posts by author
// @route   GET /api/posts/author/:userId
/**
 * Fetch published posts authored by a specific user ID.
 */
const getPostsByAuthor = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const posts = await Post.find({
      author: req.params.userId,
      status: 'published',
    })
      .populate('author', 'name avatarUrl')
      .sort({ createdAt: -1 });

    res.status(200).json({ posts });
  } catch (error) {
    console.error('Get posts by author error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update a post
// @route   PUT /api/posts/:id
/**
 * Update a post's title, content, tags, or status and record a new revision.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
const updatePost = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const { title, content, coverImageUrl, tags, status } = req.body;
    const wasPublished = post.status === 'published';
    const contentChanged = content && content !== post.content;
    const titleChanged = title && title !== post.title;

    if (contentChanged || titleChanged) {
      const nextRev = (post.revisionCount || 0) + 1;
      await PostRevision.create({
        post: post._id,
        editor: req.user._id,
        title: post.title,
        content: post.content,
        revisionNumber: nextRev,
        note: req.body.revisionNote || '',
      });
      post.revisionCount = nextRev;
    }

    post.title = title || post.title;
    post.content = content || post.content;
    post.coverImageUrl =
      coverImageUrl !== undefined ? coverImageUrl : post.coverImageUrl;
    post.tags = tags || post.tags;
    post.status = status || post.status;

    const updatedPost = await post.save();
    await updatedPost.populate('author', 'name avatarUrl');

    if (updatedPost.status === 'published' && (contentChanged || !wasPublished)) {
      Promise.resolve(processPostEmbeddings(updatedPost._id, updatedPost.content)).catch((e) =>
        console.warn('Embedding pipeline error:', e.message)
      );
    }

    res.status(200).json(updatedPost);
  } catch (error) {
    console.error('Update post error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Delete a post
// @route   DELETE /api/posts/:id
/**
 * Delete a post and its associated revisions if requested by the author.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
const deletePost = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    await post.deleteOne();
    res.status(200).json({ message: 'Post deleted' });
  } catch (error) {
    console.error('Delete post error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Create an editable fork of an existing published post with lineage tracking.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
const forkPost = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }
    const source = await Post.findById(req.params.id).populate('author', 'name');
    if (!source) return res.status(404).json({ message: 'Post not found' });
    if (source.status !== 'published' && source.author._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only published posts can be forked' });
    }
    const rootId = source.rootPost || source._id;
    const fork = await Post.create({
      author: req.user._id,
      title: source.title.startsWith('Fork:') ? source.title : `Fork: ${source.title}`,
      content: source.content,
      excerpt: source.excerpt || '',
      coverImageUrl: source.coverImageUrl || '',
      tags: source.tags || [],
      status: 'draft',
      forkedFrom: source._id,
      rootPost: rootId,
    });
    await Post.findByIdAndUpdate(source._id, { $inc: { forkCount: 1 } });
    const populated = await Post.findById(fork._id)
      .populate('author', 'name avatarUrl')
      .populate('forkedFrom', 'title slug');
    res.status(201).json(populated);
  } catch (error) {
    console.error('Fork post error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Fetch revision history snapshots for a post (owner-only).
 */
const getPostRevisions = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    const revisions = await PostRevision.find({ post: post._id })
      .sort({ revisionNumber: -1 })
      .populate('editor', 'name avatarUrl')
      .limit(50);
    res.status(200).json({ revisions, currentRevisionCount: post.revisionCount || 0 });
  } catch (error) {
    console.error('Get revisions error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Fetch published forks of a given post ID.
 */
const getPostForks = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post ID' });
    }
    const forks = await Post.find({ forkedFrom: req.params.id, status: 'published' })
      .populate('author', 'name avatarUrl')
      .sort({ createdAt: -1 })
      .limit(50);
    res.status(200).json({ forks });
  } catch (error) {
    console.error('Get forks error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

/** Restore post content from a revision snapshot (owner only). Current state is saved as a new revision first. */
/**
 * Restore a post's title and content to a prior saved revision.
 */
const restoreRevision = async (req, res) => {
  try {
    if (
      !mongoose.Types.ObjectId.isValid(req.params.id) ||
      !mongoose.Types.ObjectId.isValid(req.params.revisionId)
    ) {
      return res.status(400).json({ message: 'Invalid post or revision ID' });
    }
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    const revision = await PostRevision.findOne({
      _id: req.params.revisionId,
      post: post._id,
    });
    if (!revision) return res.status(404).json({ message: 'Revision not found' });

    const nextRev = (post.revisionCount || 0) + 1;
    await PostRevision.create({
      post: post._id,
      editor: req.user._id,
      title: post.title,
      content: post.content,
      revisionNumber: nextRev,
      note: `Auto-save before restore to r${revision.revisionNumber}`,
    });

    post.title = revision.title;
    post.content = revision.content;
    post.revisionCount = nextRev;
    await post.save();
    await post.populate('author', 'name avatarUrl');

    if (post.status === 'published') {
      try {
        const { processPostEmbeddings } = require('../services/embeddingPipeline');
        Promise.resolve(processPostEmbeddings(post._id, post.content)).catch((e) =>
          console.warn('Embedding pipeline error:', e.message)
        );
      } catch (_) {}
    }

    res.status(200).json(post);
  } catch (error) {
    console.error('Restore revision error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  createPost,
  getPosts,
  getPostBySlug,
  getMyPosts,
  getPostsByAuthor,
  updatePost,
  deletePost,
  forkPost,
  getPostRevisions,
  getPostForks,
  restoreRevision,
};
