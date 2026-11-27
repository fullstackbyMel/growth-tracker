import { Link } from "react-router-dom";
import MilestoneVisual from "./MilestoneVisual";
import ProgressBar from "./ProgressBar";

function ProjectCard({ project }) {
  const { progress } = project;
  const milestone = progress.current_milestone;
  const next = progress.next_milestone;

  return (
    <article className="card project-card">
      <header className="project-card-header">
        <MilestoneVisual
          theme={project.visual_theme}
          stageIndex={progress.stage_index}
          stageCount={progress.stage_count}
          title={milestone?.title ?? project.title}
          fallbackIcon={project.icon}
          size={72}
        />
        <div>
          <h3>
            <span aria-hidden="true">{project.icon}</span>{" "}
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
          {milestone.title}
          <span className="muted">
            {" "}
            · Stage {progress.stage_index + 1} of {progress.stage_count}
          </span>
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
          Next: {next.title} at {next.threshold_percentage}%
        </p>
      )}
    </article>
  );
}

export default ProjectCard;