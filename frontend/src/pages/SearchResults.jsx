import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import Navbar from "../components/Navbar";
import ThreadCard from "../components/ThreadCard";
import Loader from "../components/Loader";
import api from "../api";

const SearchResults = () => {
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchResults = async (p = 1) => {
    setLoading(true);
    try {
      const res = await api.get(`/api/threads/search?q=${encodeURIComponent(query)}&page=${p}&limit=10`);
      setThreads(res.data.threads);
      setTotalPages(res.data.pages);
      setPage(res.data.page);
      setTotal(res.data.total);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (query) fetchResults();
    else setLoading(false);
  }, [query]);

  return (
    <div>
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">
            Search Results
          </h1>
          {query && (
            <p className="text-gray-500 mt-1">
              {total} result{total !== 1 ? "s" : ""} for &quot;{query}&quot;
            </p>
          )}
        </div>

        {loading ? (
          <Loader />
        ) : threads.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-gray-400 text-lg">
              {query ? "No threads found matching your search" : "Enter a search term"}
            </p>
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
              onClick={() => fetchResults(page - 1)}
              disabled={page <= 1}
              className="btn-secondary text-sm disabled:opacity-30"
            >
              Previous
            </button>
            <span className="text-sm text-gray-500 px-4">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => fetchResults(page + 1)}
              disabled={page >= totalPages}
              className="btn-secondary text-sm disabled:opacity-30"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default SearchResults;
