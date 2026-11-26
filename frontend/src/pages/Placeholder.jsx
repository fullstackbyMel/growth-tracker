function Placeholder({ title, phase }) {
  return (
    <div>
      <h1>{title}</h1>
      <p className="muted" style={{ marginTop: "0.5rem" }}>
        Coming in {phase}.
      </p>
    </div>
  );
}

export default Placeholder;