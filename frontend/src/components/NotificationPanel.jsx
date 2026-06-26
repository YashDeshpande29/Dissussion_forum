import { useContext, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { SocketContext } from "../context/SocketContext";
import api from "../api";

const NotificationPanel = ({ onClose }) => {
  const { notifications, setNotifications, setUnreadCount } = useContext(SocketContext);
  const navigate = useNavigate();

  useEffect(() => {
    api
      .get("/api/notifications/all")
      .then(({ data }) => {
        setNotifications((prev) => {
          const map = new Map();
          data.forEach((n) => map.set(n.id, n));
          prev.forEach((n) => {
            if (!map.has(n.id)) map.set(n.id, n);
          });
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
          );
        });
      })
      .catch(console.error);

    api
      .get("/api/notifications/unread-count")
      .then(({ data }) => setUnreadCount(data.count))
      .catch(console.error);
  }, []);

  const markAllRead = async () => {
    try {
      await api.put("/api/notifications/read-all");
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error(err);
    }
  };

  const handleClick = async (notif) => {
    if (!notif.read) {
      try {
        await api.put(`/api/notifications/${notif.id}/read`);
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch (err) {
        console.error(err);
      }
    }

    if (notif.threadId) {
      navigate(`/thread/${notif.threadId}`);
      onClose();
    }
  };

  const typeIcon = (type) => {
    switch (type) {
      case "post_reply":
      case "comment_reply":
      case "comment_created":
        return "💬";
      case "user_mentioned":
        return "@";
      case "thread_created": return "📝";
      case "thread_deleted":
      case "comment_deleted": return "🗑️";
      case "like_thread":
      case "like_comment": return "❤️";
      default: return "🔔";
    }
  };

  const timeAgo = (dateStr) => {
    if (!dateStr) return "";
    const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (seconds < 60) return "now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    return `${Math.floor(hours / 24)}d`;
  };

  return (
    <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-xl shadow-lg border border-gray-200 z-50 max-h-96 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <h3 className="font-semibold text-sm">Notifications</h3>
        <button onClick={markAllRead} className="text-xs text-indigo-600 hover:underline">
          Mark all read
        </button>
      </div>

      <div className="overflow-y-auto max-h-72">
        {notifications.length === 0 ? (
          <p className="text-center text-gray-400 text-sm py-8">No notifications yet</p>
        ) : (
          notifications.map((notif) => (
            <div
              key={notif.id}
              onClick={() => handleClick(notif)}
              className={`px-4 py-3 cursor-pointer hover:bg-gray-50 transition-colors border-b border-gray-50 ${
                !notif.read ? "bg-indigo-50/50" : ""
              }`}
            >
              <div className="flex gap-3 items-start">
                <span className="text-lg">{typeIcon(notif.type)}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-700 line-clamp-2">{notif.message}</p>
                  <span className="text-xs text-gray-400 mt-0.5 block">
                    {timeAgo(notif.createdAt)}
                  </span>
                </div>
                {!notif.read && (
                  <div className="w-2 h-2 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default NotificationPanel;
