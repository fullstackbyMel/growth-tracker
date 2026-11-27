import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { getProjects } from "../api/tracker";
import ProjectCard from "../components/ProjectCard";
import "./Projects.css";

const FILTERS = [
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "archived", label: "Archived" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All" },
];

function Projects() {
  const [projects, setProjects] = useState([]);
  const [filter, setFilter] = useState("active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getProjects()
      .then(setProjects)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="state-message">Loading projects...</p>;
  if (error) return <p className="state-message error">Could not load projects: {error}</p>;

  const countFor = (value) =>
    value === "all" ? projects.length : projects.filter((p) => p.status === value).length;

  const visible =
    filter === "all" ? projects : projects.filter((p) => p.status === filter);

  return (
    <div>
      <header className="page-header-row">
        <div>
          <h1>My Projects</h1>
          <p className="muted">Each project is a roadmap to the person you are becoming.</p>
        </div>
        <Link to="/projects/new" className="btn btn-primary">
          <Plus size={18} /> New project
        </Link>
      </header>

            <div className="filter-tabs" role="group" aria-label="Filter projects by status">
        {FILTERS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            className={`filter-tab ${filter === value ? "selected" : ""}`}
            onClick={() => setFilter(value)}
          >
            {label} <span className="filter-count">{countFor(value)}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="card empty-state">
          <p>
            {projects.length === 0
              ? "🌱 No projects yet. Start with the first goal you care about."
              : `No ${filter} projects.`}
          </p>
          {projects.length === 0 && (
            <Link to="/projects/new" className="btn btn-primary">
              Create your first project
            </Link>
          )}
        </div>
      ) : (
        <section className="project-grid">
          {visible.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </section>
      )}
    </div>
  );
}

export default Projects;