import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Archive, ArrowDown, ArrowLeft, ArrowUp, Ban, Pause, Pencil, Play, Plus,
  RefreshCw, RotateCcw, Trash2,
} from "lucide-react";
import {
  createTask, deleteProject, deleteTask, getProject, getTasks, previewRestart,
  reorderTasks, restartProject, updateProject, updateTask,
} from "../api/tracker";
import { formatLongDate, localDateString, parseLocalDate } from "../utils/date";
import { errorText } from "../utils/errors";
import useCompletion from "../hooks/useCompletion";
import CompletionToast from "../components/CompletionToast";
import MilestoneVisual from "../components/MilestoneVisual";
import ProgressBar from "../components/ProgressBar";
import TaskAdder from "../components/TaskAdder";
import TaskForm from "../components/TaskForm";
import TaskRow from "../components/TaskRow";
import "./Projects.css";

// Which status buttons make sense for each current status.
const STATUS_ACTIONS = {
  active: [
    { label: "Pause", status: "paused", icon: Pause },
    { label: "Archive", status: "archived", icon: Archive },
  ],
  paused: [
    { label: "Resume", status: "active", icon: Play },
    { label: "Archive", status: "archived", icon: Archive },
  ],
  archived: [{ label: "Reactivate", status: "active", icon: RotateCcw }],
  completed: [{ label: "Reactivate", status: "active", icon: RotateCcw }],
};

const dayText = (iso) =>
  parseLocalDate(iso).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });

function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hash } = useLocation();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Task form state
  const [showForm, setShowForm] = useState(false);
  const [formKey, setFormKey] = useState(0); // changing this resets the Add form
  const [lastDate, setLastDate] = useState(() => localDateString());
  const [editingId, setEditingId] = useState(null);

  // Jumping to a task from the calendar or dashboard: /projects/7#task-123
  const [highlightId, setHighlightId] = useState(null);
  const handledHash = useRef("");

  // Reload the project (its progress depends on its tasks) and its task list.
  const refresh = useCallback(async () => {
    try {
      const [projectData, taskData] = await Promise.all([
        getProject(id),
        getTasks({ project: id }),
      ]);
      setProject(projectData);
      setTasks(taskData);
    } catch (err) {
      setError(err.response?.status === 404 ? "Project not found." : err.message);
    }
  }, [id]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Hooks must ALL run on every render, so these go above the early returns.
  const completion = useCompletion(refresh);

  // Scroll to the task named in the address, once, as soon as the list is on screen.
  useEffect(() => {
    if (!hash.startsWith("#task-") || tasks.length === 0 || handledHash.current === hash) return;
    const taskId = Number(hash.slice(6));
    const element = document.getElementById(`task-${taskId}`);
    if (!element) return;
    handledHash.current = hash;
    element.scrollIntoView({ block: "center" });
    setHighlightId(taskId);
  }, [hash, tasks]);

  // The highlight fades after a few seconds.
  useEffect(() => {
    if (highlightId === null) return undefined;
    const timer = setTimeout(() => setHighlightId(null), 3000);
    return () => clearTimeout(timer);
  }, [highlightId]);

  // ---------- Project actions ----------
  async function changeStatus(status) {
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      setProject(await updateProject(id, { status }));
    } catch (err) {
      setActionError(`Could not change status: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteProject() {
    const confirmed = window.confirm(
      `Delete "${project.title}"?\n\nThis permanently deletes all of its tasks and completion history. This cannot be undone.`
    );
    if (!confirmed) return;

    setBusy(true);
    setActionError("");
    try {
      await deleteProject(id);
      navigate("/projects");
    } catch (err) {
      setActionError(`Could not delete: ${err.message}`);
      setBusy(false);
    }
  }

  // Back to Day 1: ask Django what would happen, show it, and only then do it.
  async function handleRestart() {
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      const today = localDateString(); // your LOCAL date
      const plan = await previewRestart(id, today);

      const start =
        plan.mode === "daily"
          ? `Day 1 will be today, ${dayText(plan.new_first)}.`
          : `Day 1 will be ${dayText(plan.new_first)}, the next day that matches your schedule (${plan.weekday_names.join(", ")}).`;
      const confirmed = window.confirm(
        `Restart "${project.title}"?\n\n` +
          `• All ${plan.task_count} tasks go back to "not done" (${plan.completed_count} are done now).\n` +
          `• ${start}\n` +
          `• Every task moves by the same amount. The last one moves from ${dayText(plan.old_last)} to ${dayText(plan.new_last)}.\n` +
          `• Your history, streaks and achievements are kept. Tasks that require an output will need a new one.\n\n` +
          `Continue?`
      );
      if (!confirmed) return;

      const result = await restartProject(id, today);
      setNotice(`Restarted. Day 1 is ${dayText(result.new_first)} and the last task is now on ${dayText(result.new_last)}.`);
      await refresh();
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  // ---------- Task actions ----------
  // Errors thrown here are caught by TaskForm and shown on the form.
  async function handleAdd(payload) {
    await createTask({ ...payload, project: Number(id) });
    setLastDate(payload.scheduled_date); // next task defaults to the same day
    setFormKey((key) => key + 1); // fresh, empty form
    refresh();
  }

  async function handleEdit(task, payload) {
    await updateTask(task.id, payload);
    setEditingId(null);
    refresh();
  }

  // Shared wrapper for simple one-click actions: busy state, error, refresh.
  async function runTaskAction(action) {
    setBusy(true);
    setActionError("");
    try {
      await action();
      await refresh();
    } catch (err) {
      setActionError(`Something went wrong: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  function toggleCancelled(task) {
    const status = task.status === "active" ? "cancelled" : "active";
    runTaskAction(() => updateTask(task.id, { status }));
  }

  function handleDeleteTask(task) {
    const confirmed = window.confirm(
      `Delete "${task.title}"?\n\nIts completion history is deleted too. To keep the history, cancel the task instead.`
    );
    if (confirmed) runTaskAction(() => deleteTask(task.id));
  }

  async function move(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= tasks.length) return;

    const ids = tasks.map((task) => task.id);
    [ids[index], ids[target]] = [ids[target], ids[index]]; // swap two entries

    setBusy(true);
    setActionError("");
    try {
      setTasks(await reorderTasks(id, ids)); // Django returns the new order
    } catch (err) {
      setActionError(`Could not reorder: ${err.message}. Reloading the list.`);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  if (error) return <p className="state-message error">{error}</p>;
  if (!project) return <p className="state-message">Loading...</p>;

  const { progress } = project;
  const milestone = progress.current_milestone;
  const next = progress.next_milestone;
  const dateText = (iso) => formatLongDate(parseLocalDate(iso));

  function renderTaskActions(task, index) {
    return (
      <>
        <button
          className="icon-btn"
          aria-label={`Move "${task.title}" up`}
          disabled={busy || index === 0}
          onClick={() => move(index, -1)}
        >
          <ArrowUp size={16} />
        </button>
        <button
          className="icon-btn"
          aria-label={`Move "${task.title}" down`}
          disabled={busy || index === tasks.length - 1}
          onClick={() => move(index, 1)}
        >
          <ArrowDown size={16} />
        </button>
        <button
          className="icon-btn"
          aria-label={`Edit "${task.title}"`}
          disabled={busy}
          onClick={() => setEditingId(task.id)}
        >
          <Pencil size={16} />
        </button>
        <button
          className="icon-btn"
          aria-label={
            task.status === "active"
              ? `Cancel "${task.title}"`
              : `Restore "${task.title}"`
          }
          title={task.status === "active" ? "Cancel (keeps history)" : "Restore"}
          disabled={busy}
          onClick={() => toggleCancelled(task)}
        >
          {task.status === "active" ? <Ban size={16} /> : <RotateCcw size={16} />}
        </button>
        <button
          className="icon-btn danger"
          aria-label={`Delete "${task.title}"`}
          disabled={busy}
          onClick={() => handleDeleteTask(task)}
        >
          <Trash2 size={16} />
        </button>
      </>
    );
  }

  return (
    <div>
      <Link to="/projects" className="back-link">
        <ArrowLeft size={16} /> All projects
      </Link>

      <header className="detail-header">
        <span className="detail-icon" aria-hidden="true">{project.icon}</span>
        <div>
          <h1>{project.title}</h1>
          {project.status !== "active" && <span className="badge">{project.status}</span>}{" "}
          {project.restart_count > 0 && <span className="badge">Round {project.restart_count + 1}</span>}
        </div>
      </header>

      {project.description && <p className="detail-description">{project.description}</p>}

      <p className="muted detail-dates">
        Started {dateText(project.start_date)}
        {project.target_date
          ? ` · Target ${dateText(project.target_date)}`
          : " · No deadline"}
      </p>

      <section className="card detail-progress">
        {milestone && (
          <div className="detail-milestone">
            <MilestoneVisual
              theme={project.visual_theme}
              stageIndex={progress.stage_index}
              stageCount={progress.stage_count}
              title={milestone.title}
              fallbackIcon={project.icon}
              size={120}
            />
            <div>
              <p className="milestone">{milestone.title}</p>
              <p className="muted">{milestone.description}</p>
              <p className="muted">
                Stage {progress.stage_index + 1} of {progress.stage_count}
              </p>
            </div>
          </div>
        )}
        <ProgressBar percentage={progress.percentage} label={`${project.title} progress`} />
        <p className="muted">
          {progress.percentage}% · {progress.completed_tasks} of {progress.total_tasks} tasks
          {next && ` · Next: ${next.icon} ${next.title} at ${next.threshold_percentage}%`}
        </p>
      </section>

      {project.milestones.length > 0 && (
        <>
          <h2 className="section-title">Your journey</h2>
          <ol className="stage-strip">
            {project.milestones.map((stage, index) => {
              const reached = index <= progress.stage_index;
              return (
                <li
                  key={stage.id}
                  className={`stage ${index === progress.stage_index ? "current" : ""}`}
                  aria-current={index === progress.stage_index ? "step" : undefined}
                >
                  <MilestoneVisual
                    theme={project.visual_theme}
                    stageIndex={index}
                    stageCount={project.milestones.length}
                    title={stage.title}
                    fallbackIcon={project.icon}
                    size={64}
                    locked={!reached}
                  />
                  <span className="stage-title">{stage.title}</span>
                  <span className="muted stage-threshold">
                    {reached ? `${stage.threshold_percentage}%` : `🔒 ${stage.threshold_percentage}%`}
                  </span>
                </li>
              );
            })}
          </ol>
        </>
      )}

      {actionError && <p className="form-error" role="alert">{actionError}</p>}
      {notice && <p className="muted" role="status">{notice}</p>}

      <div className="form-actions detail-actions">
        <Link to={`/projects/${id}/edit`} className="btn">
          <Pencil size={16} /> Edit
        </Link>
        {STATUS_ACTIONS[project.status].map(({ label, status, icon: Icon }) => (
          <button key={status} className="btn" disabled={busy} onClick={() => changeStatus(status)}>
            <Icon size={16} /> {label}
          </button>
        ))}
        {project.status !== "archived" && (
          <button className="btn" disabled={busy} onClick={handleRestart}>
            <RefreshCw size={16} /> Restart
          </button>
        )}
        <button className="btn btn-danger" disabled={busy} onClick={handleDeleteProject}>
          <Trash2 size={16} /> Delete
        </button>
      </div>

      <div className="section-header">
        <h2 className="section-title">
          Tasks <span className="muted">({tasks.length})</span>
        </h2>
        <button className="btn btn-primary" onClick={() => setShowForm((open) => !open)}>
          <Plus size={16} /> {showForm ? "Hide form" : "Add task"}
        </button>
      </div>

      {showForm && (
        <TaskAdder
          projectId={Number(id)}
          projectTitle={project.title}
          defaultDate={lastDate}
          formKey={formKey}
          onAdd={handleAdd}
          onSaved={refresh}
          onClose={() => setShowForm(false)}
        />
      )}

      {tasks.length === 0 ? (
        <div className="card empty-state">
          <p>📝 No tasks yet. Add them in the order you want to do them.</p>
        </div>
      ) : (
        <div className="card">
          <ul className="task-list">
            {tasks.map((task, index) =>
              editingId === task.id ? (
                <li key={task.id} className="task-edit">
                  <TaskForm
                    initial={task}
                    submitLabel="Save task"
                    onSubmit={(payload) => handleEdit(task, payload)}
                    onCancel={() => setEditingId(null)}
                  />
                </li>
              ) : (
                <TaskRow
                  key={task.id}
                  task={task}
                  number={index + 1}
                  showDate
                  showProject={false}
                  showDescription
                  highlight={highlightId === task.id}
                  onToggle={completion.toggle}
                  pending={completion.pendingId === task.id}
                  onOutputSaved={refresh}
                  actions={renderTaskActions(task, index)}
                />
              )
            )}
          </ul>
        </div>
      )}

      <CompletionToast completion={completion} />
    </div>
  );
}

export default ProjectDetail;