/* @refresh reload */
import "./app.css";
import "./pwa/install";
import { render } from "@solidjs/web";
import { onSettled } from "solid-js";
import { AppContext, createApp } from "./app/context";
import { Router } from "./app/router";
import { Shell } from "./app/Shell";
import { registerServiceWorker } from "./pwa/register";
import { restore } from "./storage";

// Saved settings decide which catalogs answer, so they load before the first screen.
const { data, problem } = await restore();

render(() => {
  const app = createApp(data);
  onSettled(() => {
    if (problem) app.notify(problem);
    registerServiceWorker(app.notify);
  });
  return (
    <AppContext value={app}>
      <Router>{(props) => <Shell>{props.children}</Shell>}</Router>
    </AppContext>
  );
}, document.getElementById("root")!);
