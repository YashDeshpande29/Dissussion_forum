import { useContext, useState, useEffect } from "react";
import { UserContext } from "../context/UserContext";
import LikeButton from "./LikeButton";
import api from "../api";
import { MdDelete } from "react-icons/md";
import { BiEdit, BiReply } from "react-icons/bi";
import { HiOutlineChevronDown, HiOutlineChevronUp } from "react-icons/hi2";

/** More than this: thread starts collapsed (Twitter-style "View replies"). */
const REPLY_COLLAPSE_THRESHOLD = 2;

const NestedComment = ({ comment, allComments, onCommentAdded, onCommentDeleted, onCommentUpdated, depth = 0 }) => {
  const { user } = useContext(UserContext);
  const [showReply, setShowReply] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(comment.content);
  const [submitting, setSubmitting] = useState(false);
  const [repliesExpanded, setRepliesExpanded] = useState(false);

  // Keep editText in sync when comment updates from parent state (e.g. real-time edit)
  useEffect(() => {
    setEditText(comment.content);
  }, [comment.content]);

  // Loose id match so replies from WebSocket/API always nest (string vs number breaks ===).
  const children = allComments.filter(
    (c) => c.parentId != null && String(c.parentId) === String(comment.id)
  );
  const sortedChildren = [...children].sort(
    (a, b) =>
      new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
  );
  const replyCount = sortedChildren.length;
  const needsReplyToggle = replyCount > REPLY_COLLAPSE_THRESHOLD;
  const showReplies = !needsReplyToggle || repliesExpanded;

  useEffect(() => {
    if (replyCount <= REPLY_COLLAPSE_THRESHOLD) {
      setRepliesExpanded(true);
    }
  }, [replyCount]);

  const canModify =
    user &&
    (user.id === comment.userId || user.role === "admin" || user.role === "moderator");

  const handleReply = async () => {
    if (!replyText.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.post("/api/comments/create", {
        content: replyText,
        threadId: parseInt(comment.threadId),
        parentId: parseInt(comment.id),
      });
      onCommentAdded(res.data);
      setReplyText("");
      setShowReply(false);
    } catch (err) {
      console.error(err);
    }
    setSubmitting(false);
  };

  const handleEdit = async () => {
    if (!editText.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.put(`/api/comments/comment/${comment.id}`, { content: editText });
      if (onCommentUpdated) onCommentUpdated(res.data);
      setIsEditing(false);
    } catch (err) {
      console.error(err);
    }
    setSubmitting(false);
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/api/comments/comment/${comment.id}`);
      onCommentDeleted(comment.id);
    } catch (err) {
      console.error(err);
    }
  };

  const timeAgo = (dateStr) => {
    const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  const maxDepth = 4;
  const indent = Math.min(depth, maxDepth);

  return (
    <div style={{ marginLeft: indent > 0 ? "1.5rem" : 0 }}>
      <div className={`py-3 ${depth > 0 ? "border-l-2 border-indigo-100 pl-4" : ""}`}>
        <div className="flex items-start gap-3">
          <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center shrink-0 mt-0.5">
            {comment.authorPic ? (
              <img src={comment.authorPic} alt="" className="w-full h-full rounded-full object-cover" />
            ) : (
              <span className="text-indigo-600 text-xs font-medium">
                {comment.username?.[0]?.toUpperCase()}
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-gray-800">@{comment.username}</span>
              <span className="text-xs text-gray-400">{timeAgo(comment.createdAt)}</span>
            </div>

            {isEditing ? (
              <div className="mt-2">
                <textarea
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  className="input-field text-sm"
                  rows={2}
                />
                <div className="flex gap-2 mt-2">
                  <button onClick={handleEdit} disabled={submitting} className="btn-primary text-xs py-1 px-3">
                    Save
                  </button>
                  <button onClick={() => setIsEditing(false)} className="btn-secondary text-xs py-1 px-3">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-700 mt-1 whitespace-pre-wrap">{comment.content}</p>
            )}

            <div className="flex items-center gap-3 mt-2">
              <LikeButton
                type="comment"
                id={comment.id}
                initialCount={comment.likeCount || 0}
                size="sm"
              />

              {user && (
                <button
                  onClick={() => setShowReply(!showReply)}
                  className="flex items-center gap-1 text-xs text-gray-500 hover:text-indigo-600 transition-colors"
                >
                  <BiReply size={16} /> Reply
                </button>
              )}

              {canModify && !isEditing && (
                <>
                  {user.id === comment.userId && (
                    <button
                      onClick={() => setIsEditing(true)}
                      className="text-xs text-gray-400 hover:text-indigo-600 transition-colors"
                    >
                      <BiEdit size={16} />
                    </button>
                  )}
                  <button
                    onClick={handleDelete}
                    className="text-xs text-gray-400 hover:text-red-600 transition-colors"
                  >
                    <MdDelete size={16} />
                  </button>
                </>
              )}
            </div>

            {showReply && (
              <div className="mt-3 flex gap-2">
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to @${comment.username}...`}
                  className="input-field text-sm flex-1"
                  onKeyDown={(e) => e.key === "Enter" && handleReply()}
                />
                <button onClick={handleReply} disabled={submitting} className="btn-primary text-xs">
                  Reply
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {needsReplyToggle && !repliesExpanded && (
        <div
          className="flex gap-3 mt-1"
          style={{ marginLeft: indent > 0 ? "1.5rem" : 0 }}
        >
          <div className="flex w-7 shrink-0 justify-center pt-1">
            <div className="w-0.5 min-h-[2.5rem] rounded-full bg-gray-200 self-stretch" />
          </div>
          <button
            type="button"
            onClick={() => setRepliesExpanded(true)}
            className="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-gray-600 bg-gray-100/90 hover:bg-gray-200/90 active:scale-[0.99] transition"
          >
            <span>View {replyCount} replies</span>
            <HiOutlineChevronDown className="text-base opacity-70" aria-hidden />
          </button>
        </div>
      )}

      {needsReplyToggle && repliesExpanded && (
        <div
          className="flex gap-3 mt-1"
          style={{ marginLeft: indent > 0 ? "1.5rem" : 0 }}
        >
          <div className="flex w-7 shrink-0 justify-center pt-1">
            <div className="w-0.5 min-h-[2.25rem] rounded-full bg-gray-200 self-stretch" />
          </div>
          <button
            type="button"
            onClick={() => setRepliesExpanded(false)}
            className="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-gray-500 bg-transparent hover:bg-gray-100 active:scale-[0.99] transition"
          >
            <span>Hide replies</span>
            <HiOutlineChevronUp className="text-base opacity-70" aria-hidden />
          </button>
        </div>
      )}

      {showReplies &&
        sortedChildren.map((child) => (
          <NestedComment
            key={child.id}
            comment={child}
            allComments={allComments}
            onCommentAdded={onCommentAdded}
            onCommentDeleted={onCommentDeleted}
            onCommentUpdated={onCommentUpdated}
            depth={depth + 1}
          />
        ))}
    </div>
  );
};

export default NestedComment;
