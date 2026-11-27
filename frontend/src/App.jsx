import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Achievements from "./pages/Achievements";
import Dashboard from "./pages/Dashboard";
import Placeholder from "./pages/Placeholder";
import Projects from "./pages/Projects";
import ProjectNew from "./pages/ProjectNew";
import ProjectEdit from "./pages/ProjectEdit";
import ProjectDetail from "./pages/ProjectDetail";
import Today from "./pages/Today";

function App() {
  return (
    <Routes>
      {/* Every page inside this route gets the sidebar layout */}
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />

        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/new" element={<ProjectNew />} />
        <Route path="/projects/:id" element={<ProjectDetail />} />
        <Route path="/projects/:id/edit" element={<ProjectEdit />} />

        <Route path="/today" element={<Today />} />
        <Route path="/history" element={<Placeholder title="Progress History" phase="Phase 12" />} />
        <Route path="/achievements" element={<Achievements />} />
        <Route path="/settings" element={<Placeholder title="Settings" phase="Phase 13" />} />
        <Route path="*" element={<Placeholder title="Page not found" phase="never (check the URL)" />} />
      </Route>
    </Routes>
  );
}

export default App;