import { useContext, useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import ThreadCard from "../components/ThreadCard";
import Loader from "../components/Loader";
import { UserContext } from "../context/UserContext";
import api from "../api";
import axios from "axios";

const Profile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, setUser } = useContext(UserContext);

  const [profileUser, setProfileUser] = useState(null);
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [bio, setBio] = useState("");
  const [password, setPassword] = useState("");
  const [file, setFile] = useState(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [updated, setUpdated] = useState("");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tab, setTab] = useState("threads");

  const isOwnProfile = user && String(user.id) === id;

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get(`/api/users/user/${id}`).then(({ data }) => {
        setProfileUser(data);
        setUsername(data.username);
        setEmail(data.email);
        setBio(data.bio || "");
      }),
      api.get(`/api/threads/user/${id}`).then(({ data }) => setThreads(data)),
    ])
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [id]);

  const handleUpdate = async (e) => {
    e.preventDefault();
    setError("");
    setUpdated("");

    const updateData = { username, email, bio };

    if (file) {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("upload_preset", "ml_default");
      try {
        const uploadRes = await axios.post(
          "https://api.cloudinary.com/v1_1/dv49gi2o7/image/upload",
          formData
        );
        updateData.profilePic = uploadRes.data.secure_url;
      } catch {
        setError("Failed to upload image");
        return;
      }
    }

    try {
      const res = await api.put(`/api/users/user/${id}`, updateData);
      setProfileUser(res.data);
      if (isOwnProfile) {
        setUser({ ...user, ...res.data, token: user.token });
        localStorage.setItem("user", JSON.stringify({ ...user, ...res.data }));
      }
      setUpdated("Profile updated successfully");
      setTimeout(() => setUpdated(""), 3000);
    } catch (err) {
      setError(err.response?.data?.detail || "Update failed");
    }
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    setError("");
    setUpdated("");
    try {
      await api.post("/api/auth/password-reset", {
        currentPassword,
        newPassword,
      });
      setUpdated("Password changed successfully");
      setCurrentPassword("");
      setNewPassword("");
      setTimeout(() => setUpdated(""), 3000);
    } catch (err) {
      setError(err.response?.data?.detail || "Password reset failed");
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/api/users/user/${id}`);
      if (isOwnProfile) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
      }
      navigate("/login");
    } catch (err) {
      setError("Failed to delete account");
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

  if (!profileUser) return null;

  return (
    <div>
      <Navbar />

      {confirmDelete ? (
        <div className="flex items-center justify-center h-[60vh]">
          <div className="card text-center">
            <h3 className="text-lg font-bold mb-4">Delete your account?</h3>
            <p className="text-gray-500 text-sm mb-6">
              This will permanently delete all your data.
            </p>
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
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
          <div className="flex flex-col md:flex-row gap-8">
            <div className="md:w-1/3">
              <div className="card">
                <div className="flex flex-col items-center">
                  <div className="w-24 h-24 rounded-full bg-indigo-100 flex items-center justify-center overflow-hidden mb-4">
                    {profileUser.profilePic ? (
                      <img
                        src={profileUser.profilePic}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-indigo-600 text-3xl font-bold">
                        {profileUser.username?.[0]?.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-bold">{profileUser.username}</h2>
                  <p className="text-sm text-gray-500">{profileUser.email}</p>
                  <span
                    className={`mt-2 text-xs px-3 py-1 rounded-full font-medium ${
                      profileUser.role === "admin"
                        ? "bg-red-100 text-red-700"
                        : profileUser.role === "moderator"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-indigo-100 text-indigo-700"
                    }`}
                  >
                    {profileUser.role}
                  </span>
                  {profileUser.bio && (
                    <p className="text-sm text-gray-600 mt-3 text-center">{profileUser.bio}</p>
                  )}
                  <p className="text-xs text-gray-400 mt-3">
                    Joined {new Date(profileUser.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </div>

            <div className="md:w-2/3">
              {isOwnProfile && (
                <div className="flex gap-2 mb-4">
                  <button
                    onClick={() => setTab("threads")}
                    className={`px-4 py-2 text-sm rounded-lg font-medium transition-colors ${
                      tab === "threads"
                        ? "bg-indigo-600 text-white"
                        : "bg-white text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    My Threads ({threads.length})
                  </button>
                  <button
                    onClick={() => setTab("edit")}
                    className={`px-4 py-2 text-sm rounded-lg font-medium transition-colors ${
                      tab === "edit"
                        ? "bg-indigo-600 text-white"
                        : "bg-white text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    Edit Profile
                  </button>
                  <button
                    onClick={() => setTab("security")}
                    className={`px-4 py-2 text-sm rounded-lg font-medium transition-colors ${
                      tab === "security"
                        ? "bg-indigo-600 text-white"
                        : "bg-white text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    Security
                  </button>
                </div>
              )}

              {updated && (
                <div className="bg-green-50 text-green-700 text-sm py-2 px-4 rounded-lg mb-4">
                  {updated}
                </div>
              )}
              {error && (
                <div className="bg-red-50 text-red-700 text-sm py-2 px-4 rounded-lg mb-4">
                  {error}
                </div>
              )}

              {tab === "threads" && (
                <div className="space-y-4">
                  {threads.length === 0 ? (
                    <div className="card text-center py-8">
                      <p className="text-gray-400">No threads yet</p>
                    </div>
                  ) : (
                    threads.map((t) => <ThreadCard key={t.id} thread={t} />)
                  )}
                </div>
              )}

              {tab === "edit" && isOwnProfile && (
                <form onSubmit={handleUpdate} className="card space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Profile Picture
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setFile(e.target.files[0])}
                      className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-indigo-50 file:text-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Username
                    </label>
                    <input
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                    <input
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      type="email"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Bio</label>
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      className="input-field resize-y"
                      rows={3}
                      placeholder="Tell us about yourself"
                    />
                  </div>
                  <div className="flex gap-3">
                    <button type="submit" className="btn-primary">
                      Update Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="btn-danger"
                    >
                      Delete Account
                    </button>
                  </div>
                </form>
              )}

              {tab === "security" && isOwnProfile && (
                <form onSubmit={handlePasswordReset} className="card space-y-4">
                  <h3 className="font-semibold text-gray-900">Change Password</h3>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Current Password
                    </label>
                    <input
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      type="password"
                      className="input-field"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      New Password
                    </label>
                    <input
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      type="password"
                      className="input-field"
                      required
                    />
                  </div>
                  <button type="submit" className="btn-primary">
                    Change Password
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Profile;
