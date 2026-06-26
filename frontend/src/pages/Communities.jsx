import { useState, useEffect, useContext } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import CommunityCard from "../components/CommunityCard";
import Loader from "../components/Loader";
import { UserContext } from "../context/UserContext";
import api from "../api";
import { FiSearch } from "react-icons/fi";

const Communities = () => {
  const { user } = useContext(UserContext);
  const [communities, setCommunities] = useState([]);
  const [myCommunities, setMyCommunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("all");

  useEffect(() => {
    const fetches = [
      api.get("/api/communities/all?limit=50").then(({ data }) => setCommunities(data.communities)),
    ];
    if (user) {
      fetches.push(
        api.get("/api/communities/my").then(({ data }) => setMyCommunities(data))
      );
    }
    Promise.all(fetches)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user]);

  const filtered = (tab === "joined" ? myCommunities : communities).filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.displayName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Communities</h1>
          {user && (
            <Link to="/create-community" className="btn-primary text-sm">
              Create Community
            </Link>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          {user && (
            <div className="flex gap-2">
              <button
                onClick={() => setTab("all")}
                className={`px-4 py-2 text-sm rounded-lg font-medium transition-colors ${
                  tab === "all" ? "bg-indigo-600 text-white" : "bg-white text-gray-600 hover:bg-gray-100"
                }`}
              >
                All
              </button>
              <button
                onClick={() => setTab("joined")}
                className={`px-4 py-2 text-sm rounded-lg font-medium transition-colors ${
                  tab === "joined" ? "bg-indigo-600 text-white" : "bg-white text-gray-600 hover:bg-gray-100"
                }`}
              >
                Joined ({myCommunities.length})
              </button>
            </div>
          )}

          <div className="relative flex-1">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search communities..."
              className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {loading ? (
          <Loader />
        ) : filtered.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-gray-400 text-lg">
              {search ? "No communities match your search" : "No communities yet"}
            </p>
            {user && !search && (
              <Link to="/create-community" className="btn-primary mt-4 inline-block">
                Create the first one
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filtered.map((c) => (
              <CommunityCard key={c.id} community={c} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Communities;
