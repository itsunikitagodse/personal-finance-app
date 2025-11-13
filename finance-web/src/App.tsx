import { useAuth } from "./auth";
import { useState } from "react";
import Dashboard from "./pages/Dashboard";
import AuthPage from "./pages/AuthPage";

export default function App() {
  const { user } = useAuth();
  return user ? <Dashboard /> : <AuthPage />;
}
