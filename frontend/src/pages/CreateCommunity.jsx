import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import api from "../api";
import axios from "axios";

const CreateCommunity = () => {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);
  const [bannerFile, setBannerFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleNameChange = (e) => {
    const val = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "");
    setName(val);
    if (!displayName || displayName === name) {
      setDisplayName(val);
    }
  };

  const uploadImage = async (file) => {
    const data = new FormData();
    data.append("file", file);
    data.append("upload_preset", "ml_default");
    const res = await axios.post(
      "https://api.cloudinary.com/v1_1/dv49gi2o7/image/upload",
      data
    );
    return res.data.secure_url;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name || name.length < 3) {
      setError("Name must be at least 3 characters");
      return;
    }
    setError("");
    setSubmitting(true);

    const payload = { name, displayName: displayName || name, description, rules };

    try {
      if (avatarFile) payload.avatar = await uploadImage(avatarFile);
      if (bannerFile) payload.banner = await uploadImage(bannerFile);

      const res = await api.post("/api/communities/create", payload);
      navigate(`/c/${res.data.name}`);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to create community");
    }
    setSubmitting(false);
  };

  return (
    <div>
      <Navbar />
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Create a Community</h1>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Community Name
            </label>
            <div className="flex items-center">
              <span className="text-gray-400 text-sm mr-1">c/</span>
              <input
                value={name}
                onChange={handleNameChange}
                placeholder="my_community"
                className="input-field"
                maxLength={30}
                required
              />
            </div>
            <p className="text-xs text-gray-400 mt-1">
              3-30 characters. Letters, numbers, underscores only. Cannot be changed later.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Display Name
            </label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="My Community"
              className="input-field"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this community about?"
              rows={3}
              className="input-field resize-y"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Rules (optional)
            </label>
            <textarea
              value={rules}
              onChange={(e) => setRules(e.target.value)}
              placeholder="Community rules and guidelines..."
              rows={3}
              className="input-field resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Avatar (optional)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setAvatarFile(e.target.files[0])}
                className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-indigo-50 file:text-indigo-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Banner (optional)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setBannerFile(e.target.files[0])}
                className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-indigo-50 file:text-indigo-600"
              />
            </div>
          </div>

          {error && (
            <p className="text-red-500 text-sm bg-red-50 py-2 px-4 rounded-lg">{error}</p>
          )}

          <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
            {submitting ? "Creating..." : "Create Community"}
          </button>

          <p className="text-xs text-gray-400 text-center">
            You will become the moderator of this community.
          </p>
        </form>
      </div>
    </div>
  );
};

export default CreateCommunity;
