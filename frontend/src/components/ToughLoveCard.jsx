import useLocalStorage from "../hooks/useLocalStorage";

// The hook lives in this small component, so the Dashboard (which has early
// returns) needs no new hook.
function ToughLoveCard({ message }) {
  const [show] = useLocalStorage("growth.showToughLove", true);
  if (show === false || !message) return null;

  return (
    <section className="card tough-love" aria-label="Tough love for today">
      <p className="stat-label">Tough love</p>
      <p>{message}</p>
    </section>
  );
}

export default ToughLoveCard;