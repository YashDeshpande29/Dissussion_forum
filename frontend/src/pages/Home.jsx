import { useState, useEffect, useContext } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import ThreadCard from "../components/ThreadCard";
import CommunityCard from "../components/CommunityCard";
import Loader from "../components/Loader";
import { UserContext } from "../context/UserContext";
import { SocketContext } from "../context/SocketContext";
import api from "../api";

const Home = () => {
  const { user } = useContext(UserContext);
  const { subscribe } = useContext(SocketContext);

  const [threads, setThreads] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [feed, setFeed] = useState("all");
  const [myCommunities, setMyCommunities] = useState([]);

  const fetchThreads = async (p = 1, f = feed) => {
    setLoading(true);
    try {
      let url = `/api/threads/all?page=${p}&limit=10`;
      if (f === "joined" && user) url += "&feed=joined";
      const res = await api.get(url);
      setThreads(res.data.threads);
      setTotalPages(res.data.pages);
      setPage(res.data.page);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchThreads(1, feed);
  }, [feed]);

  useEffect(() => {
    if (user) {
      api
        .get("/api/communities/my")
        .then(({ data }) => setMyCommunities(data))
        .catch(console.error);
    }
  }, [user]);

  useEffect(() => {
    const unsub1 = subscribe("new_thread", (data) => {
      if (page !== 1) return;
      if (feed === "joined" && user) {
        const joinedIds = new Set(myCommunities.map((c) => c.id));
        if (!joinedIds.has(data.communityId)) return;
      }
      setThreads((prev) => [data, ...prev.slice(0, 9)]);
    });
    const unsub2 = subscribe("thread_deleted", (data) => {
      setThreads((prev) => prev.filter((t) => t.id !== data.threadId));
    });
    const unsub3 = subscribe("like_update", (data) => {
      setThreads((prev) =>
        prev.map((t) =>
          String(t.id) === String(data.threadId) ? { ...t, likeCount: data.likeCount } : t
        )
      );
    });
    return () => { unsub1(); unsub2(); unsub3(); };
  }, [subscribe, page, feed, user, myCommunities]);

  return (
    <>
      <Navbar />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        <div className="flex flex-col md:flex-row gap-6">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-6">
              <div className="flex gap-2">
                <button
                  onClick={() => setFeed("all")}
                  className={`px-4 py-2 text-sm rounded-lg font-medium transition-colors ${
                    feed === "all"
                      ? "bg-indigo-600 text-white"
                      : "bg-white text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  All Threads
                </button>
                {user && (
                  <button
                    onClick={() => setFeed("joined")}
                    className={`px-4 py-2 text-sm rounded-lg font-medium transition-colors ${
                      feed === "joined"
                        ? "bg-indigo-600 text-white"
                        : "bg-white text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    My Feed
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <Loader />
            ) : threads.length === 0 ? (
              <div className="text-center py-16">
                <p className="text-gray-400 text-lg">
                  {feed === "joined"
                    ? "No threads from your communities yet. Join some communities!"
                    : "No threads yet. Join a community and start a discussion!"}
                </p>
                <Link to="/communities" className="btn-primary mt-4 inline-block">
                  Browse Communities
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {threads.map((thread) => (
                  <ThreadCard key={thread.id} thread={thread} />
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-8">
                <button
                  onClick={() => fetchThreads(page - 1, feed)}
                  disabled={page <= 1}
                  className="btn-secondary text-sm disabled:opacity-30"
                >
                  Previous
                </button>
                <span className="text-sm text-gray-500 px-4">
                  Page {page} of {totalPages}
                </span>
                <button
                  onClick={() => fetchThreads(page + 1, feed)}
                  disabled={page >= totalPages}
                  className="btn-secondary text-sm disabled:opacity-30"
                >
                  Next
                </button>
              </div>
            )}
          </div>

          <div className="md:w-72 shrink-0">
            {user && (
              <div className="card mb-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold text-gray-800 text-sm">My Communities</h3>
                  <Link to="/communities" className="text-xs text-indigo-600 hover:underline">
                    Browse
                  </Link>
                </div>

                {myCommunities.length === 0 ? (
                  <div className="text-center py-4">
                    <p className="text-xs text-gray-400 mb-2">You haven't joined any communities</p>
                    <Link to="/communities" className="text-xs text-indigo-600 hover:underline">
                      Explore communities
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {myCommunities.slice(0, 8).map((c) => (
                      <CommunityCard key={c.id} community={c} compact />
                    ))}
                    {myCommunities.length > 8 && (
                      <Link to="/communities" className="block text-xs text-indigo-600 hover:underline text-center pt-2">
                        View all ({myCommunities.length})
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="card">
              <h3 className="font-semibold text-gray-800 text-sm mb-3">Quick Links</h3>
              <div className="space-y-2">
                <Link to="/communities" className="block text-sm text-gray-600 hover:text-indigo-600 transition-colors">
                  Browse Communities
                </Link>
                {user && (
                  <Link to="/create-community" className="block text-sm text-gray-600 hover:text-indigo-600 transition-colors">
                    Create a Community
                  </Link>
                )}
                {!user && (
                  <>
                    <Link to="/login" className="block text-sm text-gray-600 hover:text-indigo-600 transition-colors">
                      Sign In
                    </Link>
                    <Link to="/register" className="block text-sm text-gray-600 hover:text-indigo-600 transition-colors">
                      Create Account
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Home;
