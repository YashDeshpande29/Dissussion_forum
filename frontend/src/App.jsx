import { Routes, Route, Navigate } from "react-router-dom";
import { useContext } from "react";
import { UserContext } from "./context/UserContext";
import Home from "./pages/Home";
import Register from "./pages/Register";
import Login from "./pages/Login";
import LogOut from "./pages/LogOut";
import ThreadView from "./pages/ThreadView";
import CreateThread from "./pages/CreateThread";
import EditThread from "./pages/EditThread";
import Profile from "./pages/Profile";
import AdminDashboard from "./pages/AdminDashboard";
import ModeratorDashboard from "./pages/ModeratorDashboard";
import SearchResults from "./pages/SearchResults";
import Communities from "./pages/Communities";
import CommunityView from "./pages/CommunityView";
import CreateCommunity from "./pages/CreateCommunity";
import CommunitySettings from "./pages/CommunitySettings";
import Loader from "./components/Loader";

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useContext(UserContext);
  if (loading) return <Loader />;
  if (!user) return <Navigate to="/login" />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" />;
  return children;
}

const App = () => {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/logout" element={<LogOut />} />
      <Route path="/thread/:id" element={<ThreadView />} />
      <Route path="/search" element={<SearchResults />} />
      <Route path="/communities" element={<Communities />} />
      <Route path="/c/:name" element={<CommunityView />} />
      <Route
        path="/create-community"
        element={
          <ProtectedRoute>
            <CreateCommunity />
          </ProtectedRoute>
        }
      />
      <Route
        path="/c/:name/settings"
        element={
          <ProtectedRoute>
            <CommunitySettings />
          </ProtectedRoute>
        }
      />
      <Route
        path="/create-thread"
        element={
          <ProtectedRoute>
            <CreateThread />
          </ProtectedRoute>
        }
      />
      <Route
        path="/edit-thread/:id"
        element={
          <ProtectedRoute>
            <EditThread />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile/:id"
        element={
          <ProtectedRoute>
            <Profile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={["admin"]}>
            <AdminDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/moderator"
        element={
          <ProtectedRoute roles={["admin", "moderator"]}>
            <ModeratorDashboard />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
};

export default App;
