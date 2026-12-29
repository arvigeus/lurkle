import { useSearchParams } from "@solidjs/router";
import { param } from "../browse/address";
import { CatalogPicker } from "../browse/CatalogPicker";

export function MusicHeading() {
  const [search, setSearch] = useSearchParams();
  return (
    <CatalogPicker
      label="Music"
      options={[
        { value: "podcasts", label: "Podcasts" },
        { value: "concerts", label: "Live Concerts" },
      ]}
      value={param(search, "catalog")}
      onChange={(catalog) =>
        setSearch({
          catalog,
          show: undefined,
          name: undefined,
          collection: undefined,
          q: undefined,
          genre: undefined,
          type: undefined,
        })
      }
    />
  );
}
