import { useState, useEffect, useContext } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Navbar from "../components/Navbar";
import { UserContext } from "../context/UserContext";
import api from "../api";
import axios from "axios";
import { ImCross } from "react-icons/im";

const CreateThread = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedCommunity = searchParams.get("community");

  const { user } = useContext(UserContext);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [file, setFile] = useState(null);
  const [tag, setTag] = useState("");
  const [tags, setTags] = useState([]);
  const [communityId, setCommunityId] = useState(preselectedCommunity || "");
  const [myCommunities, setMyCommunities] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/api/communities/my")
      .then(({ data }) => {
        setMyCommunities(data);
        if (!communityId && data.length > 0 && !preselectedCommunity) {
          setCommunityId(data[0].id);
        }
      })
      .catch(console.error);
  }, []);

  const addTag = () => {
    if (tag.trim() && !tags.includes(tag.trim())) {
      setTags([...tags, tag.trim()]);
      setTag("");
    }
  };

  const removeTag = (i) => {
    setTags(tags.filter((_, idx) => idx !== i));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !communityId) {
      setError("Title and community are required");
      return;
    }
    setError("");
    setSubmitting(true);

    const newThread = {
      title,
      content,
      tags,
      communityId: parseInt(communityId),
    };

    if (file) {
      const data = new FormData();
      data.append("file", file);
      data.append("upload_preset", "ml_default");
      try {
        const uploadRes = await axios.post(
          "https://api.cloudinary.com/v1_1/dv49gi2o7/image/upload",
          data
        );
        const url = uploadRes.data?.secure_url;
        if (!url) {
          setError("Image upload succeeded but no URL was returned. Check your Cloudinary preset.");
          setSubmitting(false);
          return;
        }
        newThread.photo = url;
      } catch (err) {
        const detail =
          err.response?.data?.error?.message ||
          err.response?.data?.error ||
          err.message ||
          "Image upload failed";
        setError(typeof detail === "string" ? detail : "Could not upload image. Check Cloudinary preset (unsigned) and file type.");
        setSubmitting(false);
        return;
      }
    }

    try {
      const res = await api.post("/api/threads/create", newThread);
      navigate(`/thread/${res.data.id}`);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to create thread");
    }
    setSubmitting(false);
  };

  return (
    <div>
      <Navbar />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Create New Thread</h1>

        {myCommunities.length === 0 ? (
          <div className="card text-center py-12">
            <p className="text-gray-500 mb-4">
              You need to join a community before you can post.
            </p>
            <button
              onClick={() => navigate("/communities")}
              className="btn-primary"
            >
              Browse Communities
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Community
              </label>
              <select
                value={communityId}
                onChange={(e) => setCommunityId(e.target.value)}
                className="input-field"
                required
              >
                <option value="">Select a community</option>
                {myCommunities.map((c) => (
                  <option key={c.id} value={c.id}>
                    c/{c.name} — {c.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What do you want to discuss?"
                className="input-field"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Image (optional)
              </label>
              <input
                onChange={(e) => setFile(e.target.files[0])}
                type="file"
                accept="image/*"
                className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-indigo-50 file:text-indigo-600 hover:file:bg-indigo-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tags</label>
              <div className="flex gap-2">
                <input
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  placeholder="Add a tag"
                  className="input-field flex-1"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                />
                <button type="button" onClick={addTag} className="btn-secondary">
                  Add
                </button>
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {tags.map((t, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-600 px-3 py-1 rounded-full text-sm"
                    >
                      #{t}
                      <button
                        type="button"
                        onClick={() => removeTag(i)}
                        className="text-indigo-400 hover:text-red-500"
                      >
                        <ImCross size={8} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Content</label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Share your thoughts..."
                rows={10}
                className="input-field resize-y"
              />
            </div>

            {error && (
              <p className="text-red-500 text-sm bg-red-50 py-2 px-4 rounded-lg">{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting || !title.trim() || !communityId}
              className="btn-primary w-full py-3"
            >
              {submitting ? "Creating..." : "Create Thread"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default CreateThread;
