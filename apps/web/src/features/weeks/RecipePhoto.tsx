import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { auth } from "../../lib/client";
/**
 * The recipe's photo. A photo the founder added is a private file, fetched with the member's own
 * sign-in: there is no public link to it. Practice photos travel with the app's pages.
 */
export function RecipePhoto({ src, alt }: { src: string; alt: string }) {
  const isPrivate = src.startsWith("/api/");
  const photo = useQuery({
    queryKey: ["recipePhoto", src],
    enabled: isPrivate,
    staleTime: Infinity,
    queryFn: async () => {
      const { data } = await auth.auth.getSession();
      const response = await fetch(src, {
        headers: {
          Authorization: "Bearer " + (data.session?.access_token ?? ""),
        },
      });
      if (!response.ok) throw new Error("PHOTO_UNAVAILABLE");
      return response.blob();
    },
  });
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!photo.data) return;
    const next = URL.createObjectURL(photo.data);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [photo.data]);
  if (!isPrivate) return <img src={src} alt={alt} />;
  if (photo.isError)
    return (
      <div className="recipe-photo-missing">
        <p>This photo didn’t load.</p>
        <button
          type="button"
          className="notice-action"
          onClick={() => void photo.refetch()}
        >
          Try again
        </button>
      </div>
    );
  if (!url)
    return (
      <div className="recipe-photo-missing" role="status">
        Loading the photo…
      </div>
    );
  return <img src={url} alt={alt} />;
}
