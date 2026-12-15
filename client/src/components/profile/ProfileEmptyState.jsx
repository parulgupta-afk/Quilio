/**
 * Empty state shown on a user profile when no posts are published yet.
 */
import { Link } from 'react-router-dom';

/**
 * Render an empty-state prompt when a profile has no posts yet.
 * @param {{ isSelf?: boolean }} props
 * @returns {JSX.Element}
 */
export default function ProfileEmptyState({ isSelf }) {
  return (
    <div className="profile-empty">
      <div className="profile-empty-icon">✎</div>
      <h3>No stories yet</h3>
      <p>
        {isSelf
          ? 'Share your first idea and start building your knowledge trail.'
          : 'This scholar hasn’t published any posts yet.'}
      </p>
      {isSelf && (
        <Link to="/write" className="profile-btn primary">
          Write a post
        </Link>
      )}
    </div>
  );
}
