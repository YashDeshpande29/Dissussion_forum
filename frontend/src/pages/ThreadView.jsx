import { useState, useEffect, useContext } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import NestedComment from "../components/NestedComment";
import LikeButton from "../components/LikeButton";
import Loader from "../components/Loader";
import { UserContext } from "../context/UserContext";
import { SocketContext } from "../context/SocketContext";
import api from "../api";
import { BiEdit } from "react-icons/bi";
import { MdDelete } from "react-icons/md";
import { HiOutlineChevronDown } from "react-icons/hi2";

/** Normalize ids from WebSocket payloads so nesting and dedup match REST comments. */
function normalizeComment(raw) {
  const { type: _t, ...rest } = raw;
  return {
    ...rest,
    id: Number(rest.id),
    threadId: Number(rest.threadId),
    userId: rest.userId != null ? Number(rest.userId) : rest.userId,
    parentId:
      rest.parentId != null && rest.parentId !== ""
        ? Number(rest.parentId)
        : null,
    likeCount: rest.likeCount != null ? Number(rest.likeCount) : 0,
  };
}

function removeCommentBranch(prev, rootId) {
  const idsToRemove = new Set([String(rootId)]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of prev) {
      if (
        c.parentId != null &&
        idsToRemove.has(String(c.parentId)) &&
        !idsToRemove.has(String(c.id))
      ) {
        idsToRemove.add(String(c.id));
        changed = true;
      }
    }
  }
  return prev.filter((c) => !idsToRemove.has(String(c.id)));
}

const ThreadView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(UserContext);
  const { subscribe } = useContext(SocketContext);

  const [thread, setThread] = useState(null);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [rootCommentsVisible, setRootCommentsVisible] = useState(6);

  const fetchThread = async () => {
    try {
      const res = await api.get(`/api/threads/thread/${id}`);
      setThread(res.data);
    } catch (err) {
      console.error(err);
      navigate("/");
    }
  };

  const fetchComments = async () => {
    try {
      const res = await api.get(`/api/comments/thread/${id}`);
      setComments(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchThread(), fetchComments()]).finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    setRootCommentsVisible(6);
  }, [id]);

  useEffect(() => {
    const unsub1 = subscribe("new_comment", (data) => {
      if (String(data.threadId) !== String(id)) return;
      setComments((prev) => {
        const next = normalizeComment(data);
        if (prev.some((c) => String(c.id) === String(next.id))) return prev;
        return [...prev, next];
      });
    });
    const unsub2 = subscribe("comment_deleted", (data) => {
      if (String(data.threadId) !== String(id)) return;
      setComments((prev) => removeCommentBranch(prev, data.commentId));
    });
    const unsub3 = subscribe("like_update", (data) => {
      if (String(data.threadId) !== String(id)) return;
      setThread((prev) =>
        prev
          ? { ...prev, likeCount: data.likeCount, likedByUserIds: data.likedByUserIds }
          : prev
      );
    });
    const unsub4 = subscribe("comment_like_update", (data) => {
      if (String(data.threadId) !== String(id)) return;
      const cid = String(data.commentId);
      setComments((prev) =>
        prev.map((c) =>
          String(c.id) === cid ? { ...c, likeCount: data.likeCount } : c
        )
      );
    });
    return () => { unsub1(); unsub2(); unsub3(); unsub4(); };
  }, [id, subscribe]);

  const handleAddComment = async () => {
    if (!newComment.trim() || !user) return;
    setSubmitting(true);
    try {
      const res = await api.post("/api/comments/create", {
        content: newComment,
        threadId: parseInt(id),
      });
      setComments((prev) => {
        const next = normalizeComment(res.data);
        if (prev.some((c) => String(c.id) === String(next.id))) return prev;
        return [...prev, next];
      });
      setNewComment("");
    } catch (err) {
      console.error(err);
    }
    setSubmitting(false);
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/api/threads/thread/${id}`);
      navigate("/");
    } catch (err) {
      console.error(err);
    }
  };

  const canModify =
    user &&
    thread &&
    (user.id === thread.userId || user.role === "admin" || user.role === "moderator");

  const rootComments = comments.filter((c) => !c.parentId);
  const rootCommentsShown = rootComments.slice(0, rootCommentsVisible);
  const rootHiddenCount = Math.max(0, rootComments.length - rootCommentsVisible);

  if (loading) {
    return (
      <>
        <Navbar />
        <Loader />
      </>
    );
  }

  if (!thread) return null;

  return (
    <>
      <Navbar />
      {confirmDelete ? (
        <div className="flex items-center justify-center h-[60vh]">
          <div className="card text-center">
            <h3 className="text-lg font-bold mb-4">Delete this thread?</h3>
            <p className="text-gray-500 text-sm mb-6">This action cannot be undone.</p>
            <div className="flex justify-center gap-3">
              <button onClick={handleDelete} className="btn-danger">
                Delete
              </button>
              <button onClick={() => setConfirmDelete(false)} className="btn-secondary">
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
          <article className="card">
            {thread.communityName && (
              <Link
                to={`/c/${thread.communityName}`}
                className="text-sm font-medium text-indigo-600 hover:underline"
              >
                c/{thread.communityName}
                {thread.communityDisplayName && (
                  <span className="text-gray-400 font-normal"> — {thread.communityDisplayName}</span>
                )}
              </Link>
            )}

            {thread.photo && (
              <img
                src={thread.photo}
                alt=""
                className="w-full max-h-96 object-cover rounded-lg mt-4 mb-6"
              />
            )}

            <div className="flex items-start justify-between gap-4 mt-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{thread.title}</h1>
              {canModify && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => navigate(`/edit-thread/${thread.id}`)}
                    className="p-2 text-gray-400 hover:text-indigo-600 transition-colors"
                  >
                    <BiEdit size={20} />
                  </button>
                  <button
                    onClick={() => setConfirmDelete(true)}
                    className="p-2 text-gray-400 hover:text-red-600 transition-colors"
                  >
                    <MdDelete size={20} />
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 mt-3">
              <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center overflow-hidden">
                {thread.authorPic ? (
                  <img src={thread.authorPic} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-indigo-600 text-sm font-medium">
                    {thread.username?.[0]?.toUpperCase()}
                  </span>
                )}
              </div>
              <span className="text-sm font-medium text-gray-700">@{thread.username}</span>
              <span className="text-sm text-gray-400">
                {new Date(thread.createdAt).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </span>
            </div>

            {thread.tags?.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-4">
                {thread.tags.map((tag, i) => (
                  <span
                    key={i}
                    className="text-xs bg-indigo-50 text-indigo-600 px-3 py-1 rounded-full font-medium"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-6 prose prose-gray max-w-none text-gray-700 whitespace-pre-wrap">
              {thread.content}
            </div>

            <div className="flex items-center gap-4 mt-6 pt-4 border-t border-gray-100">
              <LikeButton
                type="thread"
                id={thread.id}
                initialCount={thread.likeCount}
                likedByUserIds={thread.likedByUserIds || []}
              />
              <span className="text-sm text-gray-400">
                {comments.length} comment{comments.length !== 1 ? "s" : ""}
              </span>
            </div>
          </article>

          <div className="mt-8">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Comments</h2>

            {user && (
              <div className="flex gap-3 mb-6">
                <input
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Write a comment... (use @username to mention)"
                  className="input-field flex-1"
                  onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleAddComment()}
                />
                <button
                  onClick={handleAddComment}
                  disabled={submitting || !newComment.trim()}
                  className="btn-primary shrink-0"
                >
                  Post
                </button>
              </div>
            )}

            {rootComments.length === 0 ? (
              <p className="text-center text-gray-400 py-8">
                No comments yet. Be the first to respond!
              </p>
            ) : (
              <div className="divide-y divide-gray-100 rounded-2xl border border-gray-100 bg-white overflow-hidden">
                {rootCommentsShown.map((comment) => (
                  <div key={comment.id} className="px-1 sm:px-2 py-1">
                    <NestedComment
                      comment={comment}
                      allComments={comments}
                      onCommentAdded={(c) =>
                        setComments((prev) => {
                          const next = normalizeComment(c);
                          return prev.some((x) => String(x.id) === String(next.id))
                            ? prev
                            : [...prev, next];
                        })
                      }
                      onCommentDeleted={(cid) =>
                        setComments((prev) => removeCommentBranch(prev, cid))
                      }
                      onCommentUpdated={(updated) =>
                        setComments((prev) =>
                          prev.map((c) =>
                            String(c.id) === String(updated.id) ? { ...c, ...updated } : c
                          )
                        )
                      }
                    />
                  </div>
                ))}
                {rootHiddenCount > 0 && (
                  <div className="p-2 bg-gray-50/80">
                    <button
                      type="button"
                      onClick={() =>
                        setRootCommentsVisible((n) =>
                          Math.min(n + 12, rootComments.length)
                        )
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold text-gray-600 bg-gray-100/90 hover:bg-gray-200/90 active:scale-[0.99] transition"
                    >
                      <HiOutlineChevronDown className="text-lg opacity-70" aria-hidden />
                      <span>
                        View {rootHiddenCount} more comment
                        {rootHiddenCount !== 1 ? "s" : ""}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default ThreadView;
