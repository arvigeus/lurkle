import { Errored, Loading } from "solid-js";
import type { JSX } from "@solidjs/web";
import { describeError } from "../lib/http";

export function Problem(props: { error: unknown; retry?: () => void; fallback?: string }) {
  return (
    <div role="alert" class="flex flex-wrap items-center gap-3 py-4 text-muted">
      <span>{describeError(props.error, props.fallback ?? "Couldn’t load this part.")}</span>
      {props.retry && (
        <button type="button" class="btn" onClick={() => props.retry?.()}>
          Retry
        </button>
      )}
    </div>
  );
}

export const Pending = (props: { text?: string }) => (
  <p role="status" class="animate-pulse py-4 text-muted">
    {props.text ?? "Loading…"}
  </p>
);

/** A section that loads on its own: its wait and its failure stay inside it. */
export function Section(props: { loading?: string; children: JSX.Element }) {
  return (
    <Errored fallback={(error, reset) => <Problem error={error()} retry={reset} />}>
      <Loading fallback={<Pending text={props.loading} />}>{props.children}</Loading>
    </Errored>
  );
}
