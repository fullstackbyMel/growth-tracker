import { useNavigate } from "react-router-dom";
import { createProject } from "../api/tracker";
import ProjectForm from "../components/ProjectForm";

function ProjectNew() {
  const navigate = useNavigate();

  async function handleSubmit(payload) {
    const project = await createProject(payload);
    navigate(`/projects/${project.id}`);
  }

  return (
    <div>
      <header className="page-header">
        <h1>New project</h1>
        <p className="muted">Turn a goal into a roadmap.</p>
      </header>
      <ProjectForm
        submitLabel="Create project"
        onSubmit={handleSubmit}
        onCancel={() => navigate("/projects")}
      />
    </div>
  );
}

export default ProjectNew;