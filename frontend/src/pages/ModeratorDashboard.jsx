import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import Loader from "../components/Loader";
import api from "../api";
import { MdDelete } from "react-icons/md";

const ModeratorDashboard = () => {
  const [threads, setThreads] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchThreads = async (p = 1) => {
    try {
      const res = await api.get(`/api/threads/all?page=${p}&limit=15`);
      setThreads(res.data.threads);
      setTotalPages(res.data.pages);
      setPage(res.data.page);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    Promise.all([
      fetchThreads(),
      api.get("/api/users/stats").then(({ data }) => setStats(data)),
    ]).finally(() => setLoading(false));
  }, []);

  const handleDeleteThread = async (threadId) => {
    if (!window.confirm("Delete this thread?")) return;
    try {
      await api.delete(`/api/threads/thread/${threadId}`);
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
    } catch (err) {
      alert(err.response?.data?.detail || "Failed to delete");
    }
  };

  if (loading) {
    return (
      <>
        <Navbar />
        <Loader />
      </>
    );
  }

  return (
    <div>
      <Navbar />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Moderator Dashboard</h1>

        {stats && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            <div className="card text-center">
              <p className="text-3xl font-bold text-indigo-600">{stats.totalUsers}</p>
              <p className="text-sm text-gray-500 mt-1">Users</p>
            </div>
            <div className="card text-center">
              <p className="text-3xl font-bold text-indigo-600">{stats.totalThreads}</p>
              <p className="text-sm text-gray-500 mt-1">Threads</p>
            </div>
            <div className="card text-center">
              <p className="text-3xl font-bold text-indigo-600">{stats.totalComments}</p>
              <p className="text-sm text-gray-500 mt-1">Comments</p>
            </div>
          </div>
        )}

        <div className="card">
          <h2 className="text-lg font-semibold mb-4">All Threads</h2>

          <div className="space-y-3">
            {threads.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between py-3 px-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <div className="flex-1 min-w-0 mr-4">
                  <Link
                    to={`/thread/${t.id}`}
                    className="font-medium text-gray-900 hover:text-indigo-600 truncate block"
                  >
                    {t.title}
                  </Link>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-xs text-gray-500">@{t.username}</span>
                    <span className="text-xs text-gray-400">
                      {new Date(t.createdAt).toLocaleDateString()}
                    </span>
                    <span className="text-xs text-gray-400">
                      {t.likeCount} likes · {t.commentCount} comments
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/edit-thread/${t.id}`}
                    className="text-xs text-indigo-600 hover:underline"
                  >
                    Edit
                  </Link>
                  <button
                    onClick={() => handleDeleteThread(t.id)}
                    className="p-1.5 text-gray-400 hover:text-red-600 transition-colors"
                  >
                    <MdDelete size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {threads.length === 0 && (
            <p className="text-center text-gray-400 py-8">No threads found</p>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              <button
                onClick={() => fetchThreads(page - 1)}
                disabled={page <= 1}
                className="btn-secondary text-sm disabled:opacity-30"
              >
                Previous
              </button>
              <span className="text-sm text-gray-500 px-4">
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => fetchThreads(page + 1)}
                disabled={page >= totalPages}
                className="btn-secondary text-sm disabled:opacity-30"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ModeratorDashboard;
