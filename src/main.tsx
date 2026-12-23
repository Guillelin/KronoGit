import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./presentation/App";
import DiffWindow from "./presentation/DiffWindow";
import "./presentation/index.css";

const file = new URLSearchParams(location.search).get("file");

createRoot(document.getElementById("root")!).render(<StrictMode>{file ? <DiffWindow initial={JSON.parse(file)} /> : <App />}</StrictMode>);
