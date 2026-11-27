import useLocalStorage from "../hooks/useLocalStorage";
import { greeting } from "../utils/date";

function Greeting() {
  const [name] = useLocalStorage("growth.displayName", "");
  const clean = typeof name === "string" ? name.trim() : "";
  return (
    <h1>
      {greeting()}
      {clean ? `, ${clean}` : ""}! 👋
    </h1>
  );
}

export default Greeting;