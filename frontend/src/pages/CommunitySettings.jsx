import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import Loader from "../components/Loader";
import api from "../api";
import axios from "axios";

const CommunitySettings = () => {
  const { name } = useParams();
  const navigate = useNavigate();

  const [community, setCommunity] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [displayName, setDisplayName] = useState("");
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);
  const [bannerFile, setBannerFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api
      .get(`/api/communities/by-name/${name}`)
      .then(({ data }) => {
        setCommunity(data);
        setDisplayName(data.displayName);
        setDescription(data.description || "");
        setRules(data.rules || "");
        return api.get(`/api/communities/community/${data.id}/members`);
      })
      .then(({ data }) => setMembers(data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [name]);

  const uploadImage = async (file) => {
    const d = new FormData();
    d.append("file", file);
    d.append("upload_preset", "ml_default");
    const res = await axios.post(
      "https://api.cloudinary.com/v1_1/dv49gi2o7/image/upload",
      d
    );
    return res.data.secure_url;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg("");

    const payload = { displayName, description, rules };
    try {
      if (avatarFile) payload.avatar = await uploadImage(avatarFile);
      if (bannerFile) payload.banner = await uploadImage(bannerFile);

      const { data } = await api.put(`/api/communities/community/${community.id}`, payload);
      setCommunity(data);
      setMsg("Settings saved");
      setTimeout(() => setMsg(""), 3000);
    } catch (err) {
      setMsg(err.response?.data?.detail || "Failed to save");
    }
    setSaving(false);
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      await api.put(`/api/communities/community/${community.id}/members/${userId}`, {
        role: newRole,
      });
      setMembers((prev) =>
        prev.map((m) => (m.id === userId ? { ...m, role: newRole } : m))
      );
    } catch (err) {
      alert(err.response?.data?.detail || "Failed to update role");
    }
  };

  const handleKick = async (userId) => {
    if (!window.confirm("Remove this member?")) return;
    try {
      await api.post(`/api/communities/community/${community.id}/kick/${userId}`);
      setMembers((prev) => prev.filter((m) => m.id !== userId));
    } catch (err) {
      alert(err.response?.data?.detail || "Failed to remove member");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Delete this community? This cannot be undone.")) return;
    try {
      await api.delete(`/api/communities/community/${community.id}`);
      navigate("/communities");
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

  if (!community) return null;

  const isCreator = community.myRole === "creator";

  return (
    <div>
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">
          Settings for c/{community.name}
        </h1>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form onSubmit={handleSave} className="card space-y-4">
            <h2 className="font-semibold text-gray-800">Community Info</h2>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Display Name
              </label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="input-field resize-y"
                rows={3}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Rules</label>
              <textarea
                value={rules}
                onChange={(e) => setRules(e.target.value)}
                className="input-field resize-y"
                rows={3}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Avatar</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setAvatarFile(e.target.files[0])}
                  className="w-full text-xs"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Banner</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setBannerFile(e.target.files[0])}
                  className="w-full text-xs"
                />
              </div>
            </div>

            {msg && (
              <p className={`text-sm ${msg.includes("Failed") ? "text-red-600" : "text-green-600"}`}>
                {msg}
              </p>
            )}

            <div className="flex gap-3">
              <button type="submit" disabled={saving} className="btn-primary text-sm">
                {saving ? "Saving..." : "Save Settings"}
              </button>
              {isCreator && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="btn-danger text-sm"
                >
                  Delete Community
                </button>
              )}
            </div>
          </form>

          <div className="card">
            <h2 className="font-semibold text-gray-800 mb-4">
              Members ({members.length})
            </h2>

            <div className="space-y-2 max-h-96 overflow-y-auto">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between py-2 px-2 rounded hover:bg-gray-50"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center overflow-hidden">
                      {m.profilePic ? (
                        <img src={m.profilePic} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-indigo-600 text-xs font-medium">
                          {m.username?.[0]?.toUpperCase()}
                        </span>
                      )}
                    </div>
                    <span className="text-sm font-medium">{m.username}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {m.role === "creator" ? (
                      <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                        owner
                      </span>
                    ) : isCreator ? (
                      <>
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.id, e.target.value)}
                          className="text-xs border border-gray-200 rounded px-2 py-1"
                        >
                          <option value="member">member</option>
                          <option value="moderator">moderator</option>
                        </select>
                        <button
                          onClick={() => handleKick(m.id)}
                          className="text-xs text-red-500 hover:text-red-700"
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-gray-400">{m.role}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CommunitySettings;
