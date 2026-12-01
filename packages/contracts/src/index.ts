import { z } from "zod";
export const profileInput = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, "Enter your name.")
      .max(80, "Use 80 characters or fewer."),
  })
  .strict();
export const profileOutput = z.object({
  id: z.string().uuid(),
  displayName: z.string().max(80),
});
export const fileName = z
  .string()
  .min(1)
  .max(160)
  .regex(
    /^[a-zA-Z0-9][a-zA-Z0-9._ -]*$/,
    "Use letters, numbers, spaces, dots or dashes.",
  );
export const fileOutput = z.object({
  name: fileName,
  size: z.number().nonnegative(),
  createdAt: z.string(),
});
export type Profile = z.infer<typeof profileOutput>;
export type PrivateFile = z.infer<typeof fileOutput>;
export const mimeTypes = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "text/plain",
];
export const maxFileBytes = 2 * 1024 * 1024;

// This week (Epic 1): the week's three things, as the app sends them.
export const weekThing = z.enum(["recipe", "video", "post"]);
export type WeekThing = z.infer<typeof weekThing>;
const words = z.string().trim().min(1).max(2000);
const appPath = z
  .string()
  .regex(/^\/[a-z0-9][a-z0-9/._-]*$/)
  .transform((path) =>
    path.replace(
      /^(\/weeks\/practice-(?:chilli-oil|video-poster|starter|rescue))-illustrative\.webp$/,
      "$1.webp",
    ),
  );

export const recipeContent = z.object({
  title: words,
  intro: words,
  photo: z.object({ src: appPath, alt: words }),
  time: words,
  makes: words,
  ingredients: z.array(words).min(1),
  method: z.array(words).min(1),
  notes: z.array(z.object({ heading: words, text: words })),
});
export const videoContent = z.object({
  title: words,
  length: words,
  poster: appPath,
  sources: z
    .array(
      z.object({ src: appPath, type: z.enum(["video/webm", "video/mp4"]) }),
    )
    .min(1),
  captions: appPath,
  practice: z.boolean(),
});
export const postContent = z.object({ title: words, job: words, from: words });
export const weekOutput = z.object({
  id: z.string().uuid(),
  number: z.number().int().nonnegative(),
  title: z.string().min(1).max(80),
  isTest: z.boolean(),
  isDraft: z.boolean(),
  opensAt: z.string(),
  recipe: recipeContent,
  video: videoContent,
  post: postContent,
  ticked: z.array(weekThing).max(3),
});
export const thisWeekOutput = z.object({ week: weekOutput.nullable() });
export type Week = z.infer<typeof weekOutput>;
export const tickInput = z
  .object({ weekId: z.string().uuid(), thing: weekThing, done: z.boolean() })
  .strict();
export const tickOutput = z.object({
  weekId: z.string().uuid(),
  ticked: z.array(weekThing).max(3),
});
export const pastWeeksOutput = z.array(
  z.object({
    number: z.number().int().nonnegative(),
    title: z.string().min(1).max(80),
    isTest: z.boolean(),
    isDraft: z.boolean(),
    recipeTitle: words,
    done: z.number().int().min(0).max(3),
  }),
);
export const weekNumberInput = z
  .object({ number: z.number().int().min(0).max(100000) })
  .strict();
export const startPageSlug = z.string().regex(/^[a-z][a-z-]{1,40}$/);
export const startPageOutput = z.object({
  slug: startPageSlug,
  title: words,
  summary: words,
  intro: words,
  isDraft: z.boolean(),
  photo: z.object({ src: appPath, alt: words }).nullable(),
  sections: z.array(
    z.object({
      heading: words,
      items: z.array(words).optional(),
      text: z.array(words).optional(),
    }),
  ),
});
export const startPagesOutput = z.array(
  startPageOutput.pick({
    slug: true,
    title: true,
    summary: true,
    isDraft: true,
  }),
);
export const startPageInput = z.object({ slug: startPageSlug }).strict();
export const startPageResult = z.object({ page: startPageOutput.nullable() });

// The challenge (Epic 2): the week's posts, as the app sends them.
export const challengePhotoTypes = ["image/jpeg", "image/png", "image/webp"];
export const maxCaptionLength = 280;
export const weekPostsInput = z.object({ weekId: z.string().uuid() }).strict();
export const challengePostOutput = z.object({
  id: z.string().uuid(),
  author: z.string().min(1).max(80),
  mine: z.boolean(),
  caption: z.string().max(maxCaptionLength),
  createdAt: z.string(),
  chillies: z.number().int().nonnegative(),
  gaveChilli: z.boolean(),
});
export type ChallengePost = z.infer<typeof challengePostOutput>;
export const weekPostsOutput = z.object({
  member: z.boolean(),
  posts: z.array(challengePostOutput).max(200),
});
export const challengePostId = z.string().uuid();
export const challengePostInput = z
  .object({
    id: challengePostId,
    weekId: z.string().uuid(),
    caption: z.string().max(2000),
  })
  .strict();
export const challengeMessages = {
  notMember: "The week’s posts are for Chilli members.",
  notPhoto: "Only photos can be posted. Choose a JPG, PNG or WebP photo.",
  tooBig:
    "That photo is too big to post, even made smaller. Try another photo.",
  refused: "Check the information and try again.",
  notFound: "That post has been removed.",
};
export const chilliInput = z
  .object({ postId: challengePostId, give: z.boolean() })
  .strict();
export const chilliOutput = z.object({
  postId: challengePostId,
  chillies: z.number().int().nonnegative(),
  gaveChilli: z.boolean(),
});
export const removePostInput = z.object({ postId: challengePostId }).strict();
export const removePostOutput = z.object({ removed: z.literal(true) });
