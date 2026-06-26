import { useState, useEffect, useContext } from "react";
import { useParams, Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import ThreadCard from "../components/ThreadCard";
import Loader from "../components/Loader";
import { UserContext } from "../context/UserContext";
import { SocketContext } from "../context/SocketContext";
import api from "../api";
import { BiGroup, BiCog } from "react-icons/bi";

const CommunityView = () => {
  const { name } = useParams();
  const { user } = useContext(UserContext);
  const { subscribe } = useContext(SocketContext);

  const [community, setCommunity] = useState(null);
  const [threads, setThreads] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  const fetchCommunity = async () => {
    try {
      const { data } = await api.get(`/api/communities/by-name/${name}`);
      setCommunity(data);
      return data;
    } catch (err) {
      console.error(err);
      return null;
    }
  };

  const fetchThreads = async (communityId, p = 1) => {
    try {
      const { data } = await api.get(
        `/api/threads/all?community=${communityId}&page=${p}&limit=10`
      );
      setThreads(data.threads);
      setTotalPages(data.pages);
      setPage(data.page);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchCommunity().then((c) => {
      if (c) fetchThreads(c.id);
      setLoading(false);
    });
  }, [name]);

  useEffect(() => {
    const unsub1 = subscribe("new_thread", (data) => {
      if (community && data.communityId === community.id && page === 1) {
        setThreads((prev) => [data, ...prev.slice(0, 9)]);
      }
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
  }, [subscribe, community, page]);

  const handleJoin = async () => {
    if (!community) return;
    setJoining(true);
    try {
      await api.post(`/api/communities/community/${community.id}/join`);
      setCommunity({ ...community, isMember: true, myRole: "member", memberCount: community.memberCount + 1 });
    } catch (err) {
      alert(err.response?.data?.detail || "Failed to join");
    }
    setJoining(false);
  };

  const handleLeave = async () => {
    if (!community) return;
    setJoining(true);
    try {
      await api.post(`/api/communities/community/${community.id}/leave`);
      setCommunity({ ...community, isMember: false, myRole: null, memberCount: community.memberCount - 1 });
    } catch (err) {
      alert(err.response?.data?.detail || "Failed to leave");
    }
    setJoining(false);
  };

  const isMod = community && (community.myRole === "creator" || community.myRole === "moderator");

  if (loading) {
    return (
      <>
        <Navbar />
        <Loader />
      </>
    );
  }

  if (!community) {
    return (
      <>
        <Navbar />
        <div className="text-center py-16">
          <p className="text-gray-400 text-lg">Community not found</p>
        </div>
      </>
    );
  }

  return (
    <div>
      <Navbar />

      <div className="bg-white border-b border-gray-200">
        {community.banner && (
          <div className="h-40 w-full">
            <img src={community.banner} alt="" className="w-full h-full object-cover" />
          </div>
        )}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-full bg-indigo-100 flex items-center justify-center overflow-hidden shrink-0 -mt-4 border-4 border-white">
              {community.avatar ? (
                <img src={community.avatar} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-indigo-600 text-2xl font-bold">
                  {community.displayName?.[0]?.toUpperCase()}
                </span>
              )}
            </div>

            <div className="flex-1">
              <h1 className="text-xl font-bold text-gray-900">{community.displayName}</h1>
              <p className="text-sm text-gray-500">c/{community.name}</p>
              {community.description && (
                <p className="text-sm text-gray-600 mt-1">{community.description}</p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {user && community.isMember ? (
                <>
                  <Link
                    to={`/create-thread?community=${community.id}`}
                    className="btn-primary text-sm"
                  >
                    New Post
                  </Link>
                  {community.myRole !== "creator" && (
                    <button
                      onClick={handleLeave}
                      disabled={joining}
                      className="btn-secondary text-sm"
                    >
                      Leave
                    </button>
                  )}
                  {isMod && (
                    <Link
                      to={`/c/${community.name}/settings`}
                      className="p-2 text-gray-400 hover:text-indigo-600 transition-colors"
                    >
                      <BiCog size={20} />
                    </Link>
                  )}
                </>
              ) : user ? (
                <button
                  onClick={handleJoin}
                  disabled={joining}
                  className="btn-primary text-sm"
                >
                  {joining ? "Joining..." : "Join Community"}
                </button>
              ) : (
                <Link to="/login" className="btn-primary text-sm">
                  Login to Join
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        <div className="flex flex-col md:flex-row gap-6">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-gray-800">Threads</h2>
              <span className="text-sm text-gray-400">
                <BiGroup className="inline mr-1" />
                {community.memberCount} members
              </span>
            </div>

            {threads.length === 0 ? (
              <div className="card text-center py-12">
                <p className="text-gray-400">No threads yet in this community.</p>
                {community.isMember && (
                  <Link
                    to={`/create-thread?community=${community.id}`}
                    className="btn-primary text-sm mt-4 inline-block"
                  >
                    Start a discussion
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {threads.map((t) => (
                  <ThreadCard key={t.id} thread={t} />
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-8">
                <button
                  onClick={() => fetchThreads(community.id, page - 1)}
                  disabled={page <= 1}
                  className="btn-secondary text-sm disabled:opacity-30"
                >
                  Previous
                </button>
                <span className="text-sm text-gray-500 px-4">
                  Page {page} of {totalPages}
                </span>
                <button
                  onClick={() => fetchThreads(community.id, page + 1)}
                  disabled={page >= totalPages}
                  className="btn-secondary text-sm disabled:opacity-30"
                >
                  Next
                </button>
              </div>
            )}
          </div>

          <div className="md:w-72 shrink-0 space-y-4">
            {community.rules && (
              <div className="card">
                <h3 className="font-semibold text-gray-800 mb-2">Rules</h3>
                <p className="text-sm text-gray-600 whitespace-pre-wrap">{community.rules}</p>
              </div>
            )}

            {community.moderators?.length > 0 && (
              <div className="card">
                <h3 className="font-semibold text-gray-800 mb-3">Moderators</h3>
                <div className="space-y-2">
                  {community.moderators.map((mod) => (
                    <Link
                      key={mod.id}
                      to={`/profile/${mod.id}`}
                      className="flex items-center gap-2 hover:bg-gray-50 p-1 rounded transition-colors"
                    >
                      <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center overflow-hidden">
                        {mod.profilePic ? (
                          <img src={mod.profilePic} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-indigo-600 text-xs font-medium">
                            {mod.username?.[0]?.toUpperCase()}
                          </span>
                        )}
                      </div>
                      <span className="text-sm text-gray-700">{mod.username}</span>
                      <span className="text-xs text-gray-400 ml-auto">
                        {mod.role === "creator" ? "owner" : "mod"}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="card">
              <p className="text-xs text-gray-400">
                Created {new Date(community.createdAt).toLocaleDateString()}
                {community.creatorName && ` by ${community.creatorName}`}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CommunityView;
