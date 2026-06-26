import { useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { UserContext } from "../context/UserContext";

const LogOut = () => {
  const navigate = useNavigate();
  const { logout } = useContext(UserContext);

  useEffect(() => {
    logout();
    navigate("/login");
  }, []);

  return null;
};

export default LogOut;
