import { useNavigate } from "@solidjs/router";
import { useContext } from "solid-js";
import { AppContext } from "./context";

/** The root address opens Movies, as it was left. */
export function Home() {
  const app = useContext(AppContext);
  useNavigate()("/movies" + (app.remembered().movies ?? ""), { replace: true });
  return null;
}
