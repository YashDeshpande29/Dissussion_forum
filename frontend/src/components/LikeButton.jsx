import { useState, useContext, useEffect } from "react";
import { BiHeart, BiSolidHeart } from "react-icons/bi";
import { UserContext } from "../context/UserContext";
import { SocketContext } from "../context/SocketContext";
import api from "../api";

const LikeButton = ({
  type = "thread",
  id,
  initialCount = 0,
  initialLiked = false,
  likedByUserIds = [],
  size = "md",
  onUpdate,
}) => {
  const { user } = useContext(UserContext);
  const { subscribe } = useContext(SocketContext);
  const [count, setCount] = useState(initialCount);
  const [liked, setLiked] = useState(
    initialLiked || (user && likedByUserIds.includes(user.id))
  );
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    setCount(initialCount);
    setLiked(initialLiked || (user && likedByUserIds.includes(user.id)));
  }, [initialCount, initialLiked, likedByUserIds, user]);

  useEffect(() => {
    const eventType = type === "thread" ? "like_update" : "comment_like_update";
    const idField = type === "thread" ? "threadId" : "commentId";
    return subscribe(eventType, (data) => {
      if (data[idField] === id) {
        setCount(data.likeCount);
        if (user && data.likedByUserIds) {
          setLiked(data.likedByUserIds.includes(user.id));
        }
      }
    });
  }, [id, type, subscribe, user]);

  const handleLike = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) return;

    setAnimating(true);
    setTimeout(() => setAnimating(false), 300);

    const prevLiked = liked;
    const prevCount = count;
    setLiked(!liked);
    setCount(liked ? count - 1 : count + 1);

    try {
      const endpoint =
        type === "thread"
          ? `/api/likes/thread/${id}`
          : `/api/likes/comment/${id}`;
      const res = await api.post(endpoint);
      setCount(res.data.likeCount);
      if (onUpdate) onUpdate(res.data);
    } catch {
      setLiked(prevLiked);
      setCount(prevCount);
    }
  };

  const sizeClasses = size === "sm"
    ? "text-sm gap-1"
    : "text-base gap-1.5";

  const iconSize = size === "sm" ? 16 : 20;

  return (
    <button
      onClick={handleLike}
      className={`flex items-center ${sizeClasses} transition-colors ${
        liked
          ? "text-red-500"
          : "text-gray-400 hover:text-red-400"
      } ${animating ? "scale-125" : "scale-100"} transition-transform`}
      title={user ? (liked ? "Unlike" : "Like") : "Login to like"}
    >
      {liked ? <BiSolidHeart size={iconSize} /> : <BiHeart size={iconSize} />}
      <span className="text-xs font-medium">{count}</span>
    </button>
  );
};

export default LikeButton;
