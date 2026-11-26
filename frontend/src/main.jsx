import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import "./index.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {/* BrowserRouter lets every component below it read and change the URL */}
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);