import { Link } from "react-router-dom";
import { BiComment, BiHeart } from "react-icons/bi";

const ThreadCard = ({ thread }) => {
  const timeAgo = (dateStr) => {
    const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return new Date(dateStr).toLocaleDateString();
  };

  return (
    <Link to={`/thread/${thread.id}`}>
      <div className="card hover:shadow-md transition-shadow group">
        <div className="flex gap-4">
          {thread.photo && (
            <div className="hidden sm:block w-32 h-24 rounded-lg overflow-hidden shrink-0">
              <img
                src={thread.photo}
                alt=""
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
            </div>
          )}

          <div className="flex-1 min-w-0">
            {thread.communityName && (
              <Link
                to={`/c/${thread.communityName}`}
                onClick={(e) => e.stopPropagation()}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                c/{thread.communityName}
              </Link>
            )}

            <h3 className="text-lg font-semibold text-gray-900 group-hover:text-indigo-600 transition-colors truncate">
              {thread.title}
            </h3>

            <p className="text-gray-500 text-sm mt-1 line-clamp-2">
              {thread.content?.replace(/<[^>]*>/g, "").slice(0, 200)}
            </p>

            <div className="flex items-center gap-4 mt-3">
              <div className="flex items-center gap-1.5">
                <div className="w-5 h-5 rounded-full bg-indigo-100 flex items-center justify-center">
                  {thread.authorPic ? (
                    <img src={thread.authorPic} alt="" className="w-full h-full rounded-full object-cover" />
                  ) : (
                    <span className="text-indigo-600 text-xs font-medium">
                      {thread.username?.[0]?.toUpperCase()}
                    </span>
                  )}
                </div>
                <span className="text-xs text-gray-500">@{thread.username}</span>
              </div>

              <span className="text-xs text-gray-400">{timeAgo(thread.createdAt)}</span>

              <div className="flex items-center gap-3 ml-auto">
                <span className="flex items-center gap-1 text-xs text-gray-500">
                  <BiHeart className="text-red-400" />
                  {thread.likeCount || 0}
                </span>
                <span className="flex items-center gap-1 text-xs text-gray-500">
                  <BiComment className="text-indigo-400" />
                  {thread.commentCount || 0}
                </span>
              </div>
            </div>

            {thread.tags?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {thread.tags.map((tag, i) => (
                  <span key={i} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
};

export default ThreadCard;
