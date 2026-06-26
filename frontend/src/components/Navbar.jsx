import { useContext, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserContext } from "../context/UserContext";
import NotificationPanel from "./NotificationPanel";
import { FiSearch, FiMenu, FiX } from "react-icons/fi";
import { BiBell } from "react-icons/bi";
import { SocketContext } from "../context/SocketContext";

const Navbar = () => {
  const { user } = useContext(UserContext);
  const { unreadCount } = useContext(SocketContext);
  const [search, setSearch] = useState("");
  const [showNotifs, setShowNotifs] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const navigate = useNavigate();

  const handleSearch = (e) => {
    e.preventDefault();
    if (search.trim()) {
      navigate(`/search?q=${encodeURIComponent(search.trim())}`);
      setSearch("");
    }
  };

  const roleBadge = (role) => {
    const colors = {
      admin: "bg-red-100 text-red-700",
      moderator: "bg-amber-100 text-amber-700",
      member: "bg-indigo-100 text-indigo-700",
    };
    return (
      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${colors[role] || colors.member}`}>
        {role}
      </span>
    );
  };

  return (
    <nav className="bg-white border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-6 shrink-0">
            <Link to="/" className="text-xl font-bold text-indigo-600">
              BlogIT
            </Link>
            <Link
              to="/communities"
              className="hidden md:block text-sm text-gray-600 hover:text-indigo-600 transition-colors"
            >
              Communities
            </Link>
          </div>

          <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-md mx-6">
            <div className="relative w-full">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search threads..."
                className="w-full pl-10 pr-4 py-2 bg-gray-100 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all"
              />
            </div>
          </form>

          <div className="hidden md:flex items-center gap-4">
            {user ? (
              <>
                {(user.role === "admin" || user.role === "moderator") && (
                  <Link
                    to={user.role === "admin" ? "/admin" : "/moderator"}
                    className="text-sm text-gray-600 hover:text-indigo-600 transition-colors"
                  >
                    Dashboard
                  </Link>
                )}

                <div className="relative">
                  <button
                    onClick={() => setShowNotifs(!showNotifs)}
                    className="relative p-2 text-gray-600 hover:text-indigo-600 transition-colors"
                  >
                    <BiBell size={22} />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </button>
                  {showNotifs && (
                    <NotificationPanel onClose={() => setShowNotifs(false)} />
                  )}
                </div>

                <Link
                  to={`/profile/${user.id}`}
                  className="flex items-center gap-2 hover:opacity-80 transition-opacity"
                >
                  <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center overflow-hidden">
                    {user.profilePic ? (
                      <img src={user.profilePic} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-indigo-600 font-medium text-sm">
                        {user.username?.[0]?.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <span className="text-sm font-medium">{user.username}</span>
                  {roleBadge(user.role)}
                </Link>

                <Link to="/logout" className="text-sm text-gray-500 hover:text-red-600 transition-colors">
                  Logout
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="text-sm text-gray-600 hover:text-indigo-600">
                  Log in
                </Link>
                <Link to="/register" className="btn-primary text-sm">
                  Register
                </Link>
              </>
            )}
          </div>

          <button
            className="md:hidden p-2 text-gray-600"
            onClick={() => setMobileMenu(!mobileMenu)}
          >
            {mobileMenu ? <FiX size={24} /> : <FiMenu size={24} />}
          </button>
        </div>

        {mobileMenu && (
          <div className="md:hidden pb-4 space-y-3">
            <form onSubmit={handleSearch}>
              <div className="relative">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search threads..."
                  className="w-full pl-10 pr-4 py-2 bg-gray-100 rounded-lg text-sm outline-none"
                />
              </div>
            </form>
            <Link to="/communities" className="block text-sm text-gray-600 py-2" onClick={() => setMobileMenu(false)}>
              Communities
            </Link>
            {user ? (
              <div className="flex flex-col gap-2">
                {(user.role === "admin" || user.role === "moderator") && (
                  <Link to={user.role === "admin" ? "/admin" : "/moderator"} className="text-sm text-gray-600 py-2" onClick={() => setMobileMenu(false)}>
                    Dashboard
                  </Link>
                )}
                <Link to={`/profile/${user.id}`} className="text-sm text-gray-600 py-2" onClick={() => setMobileMenu(false)}>
                  Profile
                </Link>
                <Link to="/logout" className="text-sm text-red-600 py-2" onClick={() => setMobileMenu(false)}>
                  Logout
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Link to="/login" className="text-sm text-gray-600 py-2" onClick={() => setMobileMenu(false)}>Log in</Link>
                <Link to="/register" className="btn-primary text-sm text-center" onClick={() => setMobileMenu(false)}>Register</Link>
              </div>
            )}
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
