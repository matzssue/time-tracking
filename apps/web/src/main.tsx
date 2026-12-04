import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import "./styles/global.scss";

const rootElement = document.getElementById("root");
if (rootElement === null) {
  throw new Error("The page has no #root element.");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
