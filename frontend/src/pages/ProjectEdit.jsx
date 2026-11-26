import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getProject, updateProject } from "../api/tracker";
import ProjectForm from "../components/ProjectForm";

function ProjectEdit() {
  const { id } = useParams(); 
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getProject(id)
      .then(setProject)
      .catch((err) =>
        setError(err.response?.status === 404 ? "Project not found." : err.message)
      );
  }, [id]);

  async function handleSubmit(payload) {
    await updateProject(id, payload);
    navigate(`/projects/${id}`);
  }

  if (error) return <p className="state-message error">{error}</p>;
  if (!project) return <p className="state-message">Loading...</p>;

  return (
    <div>
      <header className="page-header">
        <h1>Edit project</h1>
      </header>
      <ProjectForm
        isEdit
        initial={project}
        submitLabel="Save changes"
        onSubmit={handleSubmit}
        onCancel={() => navigate(`/projects/${id}`)}
      />
    </div>
  );
}

export default ProjectEdit;