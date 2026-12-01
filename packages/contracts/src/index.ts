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
    /^[a-zA-Z0-9][a-zA-Z0-9._ ,'-]*$/,
    "Use letters, numbers, spaces, commas, apostrophes, dots or dashes.",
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

/** Where the founder keeps a week's video: a secure web address. */
const videoAddress = z
  .string()
  .url()
  .max(1000)
  .regex(/^https:\/\//);
export const recipeContent = z.object({
  title: words,
  intro: words,
  photo: z.object({
    src: appPath,
    alt: words,
    illustrative: z.boolean().optional(),
  }),
  time: words,
  makes: words,
  ingredients: z.array(words).min(1),
  method: z.array(words).min(1),
  notes: z.array(z.object({ heading: words, text: words })),
});
export const videoContent = z.object({
  title: words,
  length: words,
  poster: appPath.optional(),
  sources: z
    .array(
      z.object({
        src: z.union([appPath, videoAddress]),
        type: z.enum(["video/webm", "video/mp4"]),
      }),
    )
    .min(1),
  captions: appPath.optional(),
  captionsText: z.string().max(50_000).optional(),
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
    photo: z.object({ src: appPath, alt: words }),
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
    photo: true,
  }),
);
export const startPageInput = z.object({ slug: startPageSlug }).strict();
export const startPageResult = z.object({ page: startPageOutput.nullable() });

// The challenge (Epic 2): the week's posts, as the app sends them.
export const challengePhotoTypes = ["image/jpeg", "image/png", "image/webp"];
export const maxCaptionLength = 280;
export const weekPostsInput = z.object({ weekId: z.string().uuid() }).strict();
export const replyOutput = z.object({
  id: z.string().uuid(),
  author: z.string().min(1).max(80),
  isFounder: z.boolean(),
  body: z.string().min(1).max(maxCaptionLength),
  createdAt: z.string(),
});
export type ChallengeReply = z.infer<typeof replyOutput>;
export const challengePostOutput = z.object({
  id: z.string().uuid(),
  author: z.string().min(1).max(80),
  mine: z.boolean(),
  caption: z.string().max(maxCaptionLength),
  createdAt: z.string(),
  chillies: z.number().int().nonnegative(),
  gaveChilli: z.boolean(),
  replies: z.array(replyOutput).max(50),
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

// Members and publishing (Epic 3): what the signed-in person may reach.
export const accessOutput = z.object({
  ended: z.boolean().optional(),
  member: z.boolean(),
  founder: z.boolean(),
});
// the founder’s area (Epic 3): the members list, the Gumroad connection and every week.
export const memberListOutput = z
  .array(
    z.object({
      email: z.string().max(320),
      joinedAt: z.string(),
      source: z.enum(["gumroad", "practice", "stripe"]),
      endsAt: z.string().nullable(),
      endedReason: z.string().nullable(),
      isTest: z.boolean(),
      status: z.enum(["active", "ending", "ended"]),
    }),
  )
  .max(500);
export const gumroadStatusOutput = z.object({
  connection: z
    .object({ product: z.string().max(200), connectedAt: z.string() })
    .nullable(),
});
export const connectGumroadInput = z
  .object({ product: z.string().trim().min(1).max(200) })
  .strict();
export const connectGumroadOutput = z.object({
  privatePart: z.string().regex(/^[0-9a-f]{64}$/),
});
export const founderWeeksOutput = z
  .array(
    z.object({
      id: z.string().uuid(),
      number: z.number().int().nonnegative(),
      title: z.string().min(1).max(80),
      isTest: z.boolean(),
      opensAt: z.string(),
      recipeTitle: z.string().max(2000),
      status: z.enum(["scheduled", "this-week", "past"]),
    }),
  )
  .max(500);

// Adding next week (Epic 3): what the founder types, and the words he sees when something is wrong.
const draftText = (max: number) => z.string().max(max).default("");
export const weekDraftInput = z
  .object({
    recipe: z
      .object({
        title: draftText(200),
        intro: draftText(600),
        photoAlt: draftText(400),
        time: draftText(100),
        makes: draftText(100),
        ingredients: draftText(4000),
        method: draftText(8000),
      })
      .strict(),
    video: z
      .object({
        title: draftText(200),
        length: draftText(100),
        address: draftText(1000),
        captions: draftText(50_000),
      })
      .strict(),
    post: z
      .object({
        title: draftText(200),
        job: draftText(2000),
        from: draftText(120),
      })
      .strict(),
    opensAt: draftText(40),
  })
  .strict();
export type WeekDraftInput = z.infer<typeof weekDraftInput>;
export const weekMessages = {
  notPhoto: "Only photos can be used. Choose a JPG, PNG or WebP photo.",
  tooBig: "That photo is too big, even made smaller. Try another photo.",
  notCaptions: "Choose a captions file: .vtt or .srt.",
  notVideoAddress:
    "Check the video’s address: it starts with https:// and is where the video is kept.",
  past: "Choose an opening time from now on.",
  notSaved: "Your week didn’t save. Check your connection and try again.",
  notFounder: "Priya’s area is not for members.",
};
export const scheduledOutput = z.object({
  id: z.string().uuid(),
  number: z.number().int().nonnegative(),
  opensAt: z.string(),
});
// Before the app has its database and settings (hardening, week 20): every request gets this answer,
// and the browser says the app is not open yet rather than that the connection failed.
export const notOpenYet = {
  state: "not-open-yet",
  error: "Chilli is not open yet.",
} as const;
