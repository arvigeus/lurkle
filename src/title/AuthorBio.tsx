import { Art } from "../ui/Art";
import type { bookAuthor } from "../sources/openlibrary";

export function AuthorBio(props: { author: Awaited<ReturnType<typeof bookAuthor>> }) {
  const author = () => props.author;
  return (
    <div class="flex max-w-[75ch] items-start gap-6 max-sm:flex-col">
      <Art src={author().art} name={author().name} class="h-60 w-40 shrink-0" />
      <div class="grid min-w-0 content-start wrap-anywhere gap-3">
        <h3 class="text-2xl font-semibold">{author().name}</h3>
        <p class="leading-relaxed whitespace-pre-line text-muted">
          {author().bio ?? "Open Library has no biography."}
        </p>
        <a class="link text-sm" href={author().link} target="_blank" rel="noopener noreferrer">
          All works on Open Library
        </a>
      </div>
    </div>
  );
}
