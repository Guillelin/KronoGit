import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./presentation/App";
import DiffWindow from "./presentation/DiffWindow";
import QuickWindow from "./presentation/QuickWindow";
import { desktop } from "./container";
import "./presentation/index.css";

const file = new URLSearchParams(location.search).get("file");

const launch = file ? null : await desktop.launchTarget();

createRoot(document.getElementById("root")!).render(
  <StrictMode>{file ? <DiffWindow initial={JSON.parse(file)} /> : launch && launch[0] !== "abrir" ? <QuickWindow action={launch[0]} path={launch[1]} /> : <App initialPath={launch?.[1]} />}</StrictMode>,
);
