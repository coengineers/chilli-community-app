import { it, expect } from "vitest";
import {
  authorName,
  newestFirst,
} from "../../apps/api/src/modules/challenge/domain/post";
import {
  challengeService,
  type ChilliStore,
  type PhotoStore,
  type PostStore,
} from "../../apps/api/src/modules/challenge/application/service";
import {
  cleanCaption,
  looksLikePhoto,
  photoPath,
} from "../../apps/api/src/modules/challenge/domain/post";
const noPostChanges = {
  find: async () => null,
  add: async () => undefined,
  removeMine: async () => undefined,
};
const noChillies: ChilliStore = {
  counts: async () => new Map(),
  mine: async () => new Set(),
  give: async () => undefined,
  takeBack: async () => undefined,
};
const photosNever: PhotoStore = {
  save: async () => {
    throw Error("not used");
  },
  load: async () => {
    throw Error("not used");
  },
  remove: async () => undefined,
};
it("puts the newest post first and names a member without a display name clearly", () => {
  const posts = newestFirst([
    { id: "a", createdAt: "2026-09-23T10:00:00Z" },
    { id: "b", createdAt: "2026-09-23T11:00:00Z" },
  ]);
  expect(posts.map((p) => p.id)).toEqual(["b", "a"]);
  expect(authorName("  ")).toBe("A Chilli member");
  expect(authorName(" Practice Ana ")).toBe("Practice Ana");
});
it("gives someone who is not a member no posts at all", async () => {
  let asked = false;
  const service = challengeService(
    "me",
    { isMember: async () => false },
    {
      ...noPostChanges,
      listForWeek: async () => {
        asked = true;
        return [];
      },
    },
    { namesFor: async () => new Map() },
    photosNever,
    noChillies,
  );
  expect(await service.weekPosts("week")).toEqual({ member: false, posts: [] });
  expect(asked).toBe(false);
});
it("marks the member's own posts and names each member", async () => {
  const service = challengeService(
    "me",
    { isMember: async () => true },
    {
      ...noPostChanges,
      listForWeek: async () => [
        {
          id: "p1",
          weekId: "w",
          authorId: "me",
          caption: "Mine",
          photoType: "image/jpeg",
          createdAt: "2026-09-23T10:00:00Z",
        },
        {
          id: "p2",
          weekId: "w",
          authorId: "ben",
          caption: "",
          photoType: "image/webp",
          createdAt: "2026-09-23T12:00:00Z",
        },
      ],
    },
    { namesFor: async () => new Map([["ben", "Practice Ben"]]) },
    photosNever,
    noChillies,
  );
  const result = await service.weekPosts("w");
  expect(result.posts.map((p) => [p.id, p.author, p.mine])).toEqual([
    ["p2", "Practice Ben", false],
    ["p1", "A Chilli member", true],
  ]);
});

it("puts each post's replies under it, from the founder and from members", async () => {
  const service = challengeService(
    "me",
    { isMember: async () => true },
    {
      ...noPostChanges,
      listForWeek: async () => [
        {
          id: "p1",
          weekId: "w",
          authorId: "ben",
          caption: "Hello",
          photoType: "image/jpeg",
          createdAt: "2026-09-23T10:00:00Z",
        },
        {
          id: "p2",
          weekId: "w",
          authorId: "ben",
          caption: "",
          photoType: "image/jpeg",
          createdAt: "2026-09-23T09:00:00Z",
        },
      ],
    },
    { namesFor: async () => new Map() },
    photosNever,
    noChillies,
    {
      forPosts: async () => [
        {
          id: "r1",
          postId: "p1",
          author: "Priya",
          isFounder: true,
          body: "Lovely.",
          createdAt: "2026-09-23T11:00:00Z",
        },
      ],
    },
  );
  const result = await service.weekPosts("w");
  expect(result.posts.map((p) => p.replies.map((r) => r.author))).toEqual([
    ["Priya"],
    [],
  ]);
  expect(result.posts[0]?.replies[0]).not.toHaveProperty("postId");
});

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
it("knows a real photo from a file that only says it is one", () => {
  expect(looksLikePhoto(jpeg, "image/jpeg")).toBe(true);
  expect(
    looksLikePhoto(new TextEncoder().encode("%PDF-1.4"), "image/jpeg"),
  ).toBe(false);
  expect(looksLikePhoto(jpeg, "application/pdf")).toBe(false);
  const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
  expect(looksLikePhoto(webp, "image/webp")).toBe(true);
});
it("keeps the words optional and at most 280 characters", () => {
  expect(cleanCaption("  hello  ")).toBe("hello");
  expect(cleanCaption("")).toBe("");
  expect(() => cleanCaption("x".repeat(281))).toThrow("REFUSED");
  expect(photoPath("w", "m", "p")).toBe("w/m/p");
});
function memoryPosts(): PostStore & {
  rows: Map<string, { authorId: string }>;
} {
  const rows = new Map<string, { authorId: string }>();
  return {
    rows,
    listForWeek: async () => [],
    find: async (id) => {
      const row = rows.get(id);
      return row
        ? {
            id,
            weekId: "w",
            authorId: row.authorId,
            caption: "",
            photoType: "image/jpeg",
            createdAt: "",
            photoPath: "w/" + row.authorId + "/" + id,
          }
        : null;
    },
    add: async (post) => {
      if (rows.has(post.id)) throw Error("DUPLICATE");
      rows.set(post.id, { authorId: "me" });
    },
    removeMine: async (id) => {
      if (rows.get(id)?.authorId === "me") rows.delete(id);
    },
  };
}
it("keeps the same post once when it is sent twice, and refuses non-members and non-photos", async () => {
  const saved: string[] = [];
  const photos: PhotoStore = {
    save: async (path) => void saved.push(path),
    load: async () => new Blob(),
    remove: async () => undefined,
  };
  const posts = memoryPosts();
  const member = challengeService(
    "me",
    { isMember: async () => true },
    posts,
    { namesFor: async () => new Map() },
    photos,
    noChillies,
  );
  const input = {
    id: "p1",
    weekId: "w",
    caption: "Hi",
    photo: { bytes: jpeg, type: "image/jpeg" },
  };
  await member.post(input);
  await member.post(input);
  expect(posts.rows.size).toBe(1);
  expect(saved).toEqual(["w/me/p1"]);
  await expect(
    member.post({
      ...input,
      id: "p2",
      photo: { bytes: jpeg, type: "application/pdf" },
    }),
  ).rejects.toThrow("NOT_A_PHOTO");
  const stranger = challengeService(
    "me",
    { isMember: async () => false },
    posts,
    { namesFor: async () => new Map() },
    photos,
    noChillies,
  );
  await expect(stranger.post({ ...input, id: "p3" })).rejects.toThrow(
    "NOT_A_MEMBER",
  );
  await expect(stranger.photo("p1")).rejects.toThrow("NOT_A_MEMBER");
});

it("gives one chilli per member, takes it back, and never on the member's own post", async () => {
  const given = new Set<string>();
  const chillies: ChilliStore = {
    counts: async (ids) =>
      new Map(ids.map((id) => [id, given.has(id) ? 1 : 0])),
    mine: async (ids) => new Set(ids.filter((id) => given.has(id))),
    give: async (id) => void given.add(id),
    takeBack: async (id) => void given.delete(id),
  };
  const posts = memoryPosts();
  posts.rows.set("ana", { authorId: "ana" });
  posts.rows.set("mine", { authorId: "me" });
  const service = challengeService(
    "me",
    { isMember: async () => true },
    posts,
    { namesFor: async () => new Map() },
    photosNever,
    chillies,
  );
  expect(await service.chilli("ana", true)).toEqual({
    postId: "ana",
    chillies: 1,
    gaveChilli: true,
  });
  expect(await service.chilli("ana", true)).toEqual({
    postId: "ana",
    chillies: 1,
    gaveChilli: true,
  });
  expect(await service.chilli("ana", false)).toEqual({
    postId: "ana",
    chillies: 0,
    gaveChilli: false,
  });
  await expect(service.chilli("mine", true)).rejects.toThrow("REFUSED");
  await expect(service.chilli("gone", true)).rejects.toThrow("NOT_FOUND");
});

it("removes only the member's own post, with its photo", async () => {
  const removed: string[] = [];
  const photos: PhotoStore = {
    save: async () => undefined,
    load: async () => new Blob(),
    remove: async (path) => void removed.push(path),
  };
  const posts = memoryPosts();
  posts.rows.set("mine", { authorId: "me" });
  posts.rows.set("ana", { authorId: "ana" });
  const service = challengeService(
    "me",
    { isMember: async () => true },
    posts,
    { namesFor: async () => new Map() },
    photos,
    noChillies,
  );
  await expect(service.remove("ana")).rejects.toThrow("REFUSED");
  expect(posts.rows.has("ana")).toBe(true);
  expect(await service.remove("mine")).toEqual({ removed: true });
  expect(posts.rows.has("mine")).toBe(false);
  expect(removed).toEqual(["w/me/mine"]);
  await expect(service.remove("mine")).rejects.toThrow("NOT_FOUND");
});
