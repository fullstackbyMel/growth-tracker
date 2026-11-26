function ProgressBar({ percentage, label }) {
  const value = Math.max(0, Math.min(100, percentage));

  return (
    <div
      className="progress"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className="progress-fill" style={{ width: `${value}%` }} />
    </div>
  );
}

export default ProgressBar;