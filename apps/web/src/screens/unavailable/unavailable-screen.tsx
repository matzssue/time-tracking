import type { ReactElement } from "react";
import "./unavailable-screen.scss";

export function UnavailableScreen({ message }: { message: string }): ReactElement {
  return (
    <section className="unavailable-screen">
      <p className="unavailable-screen__message">{message}</p>
      <a className="unavailable-screen__link" href="#/">
        Go to the start page
      </a>
    </section>
  );
}
