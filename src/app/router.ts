import { createRouter } from "@solidjs/router";
import { lazy } from "solid-js";
import { Home } from "./Home";

export const Router = createRouter({
  routes: [
    { path: "/", component: Home },
    {
      path: "/:space",
      matchFilters: { space: ["movies", "series", "books"] },
      component: lazy(() => import("../browse/TitleSpace")),
      children: [
        { path: "/", component: () => null },
        { path: "/:id", component: lazy(() => import("../title/TitlePage")) },
      ],
    },
    { path: "/music", component: lazy(() => import("../music/MusicSpace")) },
    { path: "/games", component: lazy(() => import("../games/GamesSpace")) },
    {
      path: "/:space",
      matchFilters: { space: ["radio", "television"] },
      component: lazy(() => import("../broadcast/BroadcastSpace")),
    },
    // Addresses copied from other sites, such as IMDb's /title/tt0133093.
    { path: "*rest", component: lazy(() => import("./Elsewhere")) },
  ],
});
