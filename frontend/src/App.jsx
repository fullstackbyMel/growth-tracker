import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import Layout from "./components/Layout";
import VerseOverlay from "./components/VerseOverlay";
import Achievements from "./pages/Achievements";
import Dashboard from "./pages/Dashboard";
import History from "./pages/History";
import Login from "./pages/Login";
import Placeholder from "./pages/Placeholder";
import Projects from "./pages/Projects";
import ProjectNew from "./pages/ProjectNew";
import ProjectEdit from "./pages/ProjectEdit";
import ProjectDetail from "./pages/ProjectDetail";
import Settings from "./pages/Settings";
import Today from "./pages/Today";

function App() {
  const { status, retry } = useAuth();

  // Nothing below renders (or fetches data) until we know you are signed in.
  if (status === "loading") return <p className="state-message">Loading...</p>;

  if (status === "error") {
    return (
      <div className="card error-card" role="alert">
        <h2>Can't reach the server</h2>
        <p className="muted">Is Django running? Start it, then try again.</p>
        <button className="btn btn-primary" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  if (status === "out") return <Login />;

  return (
    <>
      <Routes>
        {/* Every page inside this route gets the sidebar layout */}
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />

          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/new" element={<ProjectNew />} />
          <Route path="/projects/:id" element={<ProjectDetail />} />
          <Route path="/projects/:id/edit" element={<ProjectEdit />} />

          <Route path="/calendar" element={<Today />} />
          <Route path="/today" element={<Navigate to="/calendar" replace />} />
          <Route path="/history" element={<History />} />
          <Route path="/achievements" element={<Achievements />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Placeholder title="Page not found" phase="never (check the URL)" />} />
        </Route>
      </Routes>

      {/* Shown once each time the app opens, after you are signed in. */}
      <VerseOverlay />
    </>
  );
}

export default App;