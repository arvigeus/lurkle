import { upstreamFetch } from "./upstream";
import { errorResponse, privateJson } from "./respond";

export async function handleGutenberg(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^\d{1,7}$/.test(id)) return privateJson({ error: "Invalid book ID." }, 400);
  try {
    const response = await upstreamFetch(
      "https://www.gutenberg.org/cache/epub/" + id + "/pg" + id + ".txt",
      { signal: AbortSignal.timeout(15000), redirect: "manual" },
    );
    if (!response.ok || !response.headers.get("Content-Type")?.startsWith("text/plain"))
      return privateJson({ error: "No plain text edition available." }, 404);
    return new Response(response.body, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch (error) {
    return errorResponse(error, "Project Gutenberg");
  }
}
