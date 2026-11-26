import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Placeholder from "./pages/Placeholder";

function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/projects" element={<Placeholder title="My Projects" phase="Phase 6" />} />
        <Route path="/today" element={<Placeholder title="Today's Tasks" phase="Phase 7-8" />} />
        <Route path="/history" element={<Placeholder title="Progress History" phase="Phase 12" />} />
        <Route path="/achievements" element={<Placeholder title="Achievements" phase="Phase 11" />} />
        <Route path="/settings" element={<Placeholder title="Settings" phase="Phase 13" />} />
        <Route path="*" element={<Placeholder title="Page not found" phase="never (check the URL)" />} />
      </Route>
    </Routes>
  );
}

export default App;