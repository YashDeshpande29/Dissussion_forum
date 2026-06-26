import { Link } from "react-router-dom";
import { BiGroup } from "react-icons/bi";
import { HiOutlineChatBubbleLeftRight } from "react-icons/hi2";

const CommunityCard = ({ community, compact = false }) => {
  if (compact) {
    return (
      <Link
        to={`/c/${community.name}`}
        className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors"
      >
        <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center overflow-hidden shrink-0">
          {community.avatar ? (
            <img src={community.avatar} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="text-indigo-600 text-sm font-bold">
              {community.displayName?.[0]?.toUpperCase()}
            </span>
          )}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-800 truncate">c/{community.name}</p>
          <p className="text-xs text-gray-400">{community.memberCount} members</p>
        </div>
      </Link>
    );
  }

  return (
    <Link to={`/c/${community.name}`}>
      <div className="card hover:shadow-md transition-shadow group">
        {community.banner && (
          <div className="h-24 -mx-6 -mt-6 mb-4 rounded-t-xl overflow-hidden">
            <img src={community.banner} alt="" className="w-full h-full object-cover" />
          </div>
        )}

        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-full bg-indigo-100 flex items-center justify-center overflow-hidden shrink-0">
            {community.avatar ? (
              <img src={community.avatar} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-indigo-600 text-lg font-bold">
                {community.displayName?.[0]?.toUpperCase()}
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-gray-900 group-hover:text-indigo-600 transition-colors">
              {community.displayName}
            </h3>
            <p className="text-sm text-gray-500">c/{community.name}</p>
            {community.description && (
              <p className="text-sm text-gray-600 mt-2 line-clamp-2">{community.description}</p>
            )}
            <div className="flex items-center gap-4 mt-3">
              <span className="flex items-center gap-1 text-xs text-gray-500">
                <BiGroup size={16} /> {community.memberCount} members
              </span>
              <span className="flex items-center gap-1 text-xs text-gray-500">
                <HiOutlineChatBubbleLeftRight size={16} /> {community.threadCount} threads
              </span>
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
};

export default CommunityCard;
