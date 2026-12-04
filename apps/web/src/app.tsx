import type { ReactElement } from "react";
import "./app.scss";

export function App(): ReactElement {
  return (
    <div className="app">
      <header className="app__top-bar">
        <span className="app__product-name">Time Tracking</span>
      </header>
      <main className="app__main" />
    </div>
  );
}
