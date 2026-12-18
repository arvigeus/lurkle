import { useLocation, useNavigate } from "@solidjs/router";
import { createEffect, useContext } from "solid-js";
import { createFetch } from "../lib/fetching";
import { Section } from "../ui/Status";
import { AppContext } from "./context";
import { redirectPath } from "./redirects";

/** Any other address: one copied from another site opens its Lurkle page. */
export default function Elsewhere() {
  const app = useContext(AppContext);
  const location = useLocation();
  const navigate = useNavigate();
  const target = createFetch((signal) =>
    redirectPath(location.pathname, app.settings.keys(), signal),
  );
  createEffect(target, (path) => {
    navigate(path, { replace: true });
  });
  return (
    <div class="mx-auto w-[min(1440px,100%-96px)] py-10 max-md:w-[calc(100%-36px)]">
      <Section loading="Finding this page…">
        <p class="text-muted">Opening {target()}…</p>
      </Section>
    </div>
  );
}
