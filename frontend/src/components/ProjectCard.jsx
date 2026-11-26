import { Link } from "react-router-dom";
import ProgressBar from "./ProgressBar";

function ProjectCard({ project }) {
  const { progress } = project;
  const milestone = progress.current_milestone;
  const next = progress.next_milestone;

  return (
    <article className="card project-card">
      <header className="project-card-header">
        <span className="project-icon" aria-hidden="true">
          {project.icon}
        </span>
        <div>
          <h3>
            <Link to={`/projects/${project.id}`} className="project-link">
              {project.title}
            </Link>
          </h3>
          {project.status !== "active" && (
            <span className="badge">{project.status}</span>
          )}
        </div>
      </header>

      {milestone && (
        <p className="milestone">
          <span aria-hidden="true">{milestone.icon}</span> {milestone.title}
        </p>
      )}

      <ProgressBar
        percentage={progress.percentage}
        label={`${project.title} progress`}
      />

      <p className="muted project-card-stats">
        {progress.percentage}% · {progress.completed_tasks} of{" "}
        {progress.total_tasks} tasks
      </p>

      {next && (
        <p className="muted project-card-next">
          Next: {next.icon} {next.title} at {next.threshold_percentage}%
        </p>
      )}
    </article>
  );
}

export default ProjectCard;