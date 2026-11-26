import { useEffect, useState } from "react";
import client from "./api/client";

function App() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client
      .get("/hello/")
      .then((response) => setMessage(response.data.message))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={{ padding: "2rem", fontFamily: "sans-serif" }}>
      <h1>Personal Growth Tracker</h1>
      {loading && <p>Connecting to Django...</p>}
      {message && <p style={{ color: "green" }}>✅ {message}</p>}
      {error && <p style={{ color: "crimson" }}>❌ Could not reach Django: {error}</p>}
    </div>
  );
}

export default App;