const RATING_ICONS = import.meta.glob<string>("../assets/ratings/*", {
  eager: true,
  import: "default",
  query: "?url",
});
const iconUrl = (name: string) =>
  Object.entries(RATING_ICONS).find(([path]) => path.includes("/rating_" + name + "."))?.[1];

export function RatingMark(props: { icon: string; label: string; class: string }) {
  return (
    <img
      src={iconUrl(props.icon)}
      alt={props.label}
      title={props.label}
      class={[props.class, "object-contain"]}
    />
  );
}
