import {
  authorName,
  canGiveChilli,
  cleanCaption,
  isPhotoType,
  looksLikePhoto,
  maxPhotoBytes,
  newestFirst,
  photoPath,
  type PostRecord,
} from "../domain/post";
/** Whether the signed-in person is on Chilli's member list. */
export interface MemberStore {
  isMember(): Promise<boolean>;
}
/** Posts the signed-in member may see: only posts by members (the store's row rules). */
export interface PostStore {
  listForWeek(weekId: string): Promise<PostRecord[]>;
  /** A post this member may see, or null. */
  find(postId: string): Promise<(PostRecord & { photoPath: string }) | null>;
  /** Adds a post as the signed-in member. "DUPLICATE" when that post id is already kept. */
  add(post: {
    id: string;
    weekId: string;
    caption: string;
    photoPath: string;
    photoType: string;
  }): Promise<void>;
  /** Removes the signed-in member's own post. */
  removeMine(postId: string): Promise<void>;
}
/** Chillies: the signed-in member's own, and each post's count. */
export interface ChilliStore {
  counts(postIds: string[]): Promise<Map<string, number>>;
  mine(postIds: string[]): Promise<Set<string>>;
  /** Giving twice leaves one chilli. */
  give(postId: string): Promise<void>;
  takeBack(postId: string): Promise<void>;
}
/** Private photos, shared with members only. */
export interface PhotoStore {
  /** Keeps a photo; saving the same photo again is not an error. */
  save(path: string, bytes: Uint8Array, type: string): Promise<void>;
  load(path: string): Promise<Blob>;
  remove(path: string): Promise<void>;
}
export interface NameStore {
  namesFor(memberIds: string[]): Promise<Map<string, string>>;
}
/** Replies under posts the member may see, oldest first. Read only. */
export interface ReplyStore {
  forPosts(postIds: string[]): Promise<
    {
      id: string;
      postId: string;
      author: string;
      isFounder: boolean;
      body: string;
      createdAt: string;
    }[]
  >;
}
export function challengeService(
  actorId: string,
  members: MemberStore,
  posts: PostStore,
  names: NameStore,
  photos: PhotoStore,
  chillies: ChilliStore,
  replies: ReplyStore = { forPosts: async () => [] },
) {
  async function mustBeMember() {
    if (!(await members.isMember())) throw new Error("NOT_A_MEMBER");
  }
  return {
    /** Posts a photo with a few words. Sending the same post again keeps it once. */
    async post(input: {
      id: string;
      weekId: string;
      caption: string;
      photo: { bytes: Uint8Array; type: string };
    }) {
      await mustBeMember();
      const caption = cleanCaption(input.caption);
      const { bytes, type } = input.photo;
      if (!isPhotoType(type) || !looksLikePhoto(bytes, type))
        throw new Error("NOT_A_PHOTO");
      if (bytes.byteLength > maxPhotoBytes) throw new Error("TOO_BIG");
      const existing = await posts.find(input.id);
      if (existing) {
        if (existing.authorId !== actorId) throw new Error("REFUSED");
        return { id: existing.id };
      }
      const path = photoPath(input.weekId, actorId, input.id);
      await photos.save(path, bytes, type);
      try {
        await posts.add({
          id: input.id,
          weekId: input.weekId,
          caption,
          photoPath: path,
          photoType: type,
        });
      } catch (error) {
        if (error instanceof Error && error.message === "DUPLICATE")
          return { id: input.id };
        await photos.remove(path).catch(() => undefined);
        throw error;
      }
      return { id: input.id };
    },
    /** Removes the member's own post; its photo and chillies go with it. */
    async remove(postId: string) {
      await mustBeMember();
      const post = await posts.find(postId);
      if (!post) throw new Error("NOT_FOUND");
      if (post.authorId !== actorId) throw new Error("REFUSED");
      await posts.removeMine(postId);
      // Nobody can open the photo once its post has gone; remove the file too.
      await photos.remove(post.photoPath).catch(() => undefined);
      return { removed: true };
    },
    /** A post's photo, for a member only, through its post. */
    async photo(postId: string) {
      await mustBeMember();
      const post = await posts.find(postId);
      if (!post) throw new Error("NOT_FOUND");
      return { blob: await photos.load(post.photoPath), type: post.photoType };
    },
    /** Gives a chilli to another member's post, or takes it back. */
    async chilli(postId: string, give: boolean) {
      await mustBeMember();
      const post = await posts.find(postId);
      if (!post) throw new Error("NOT_FOUND");
      if (!canGiveChilli(post, actorId)) throw new Error("REFUSED");
      if (give) await chillies.give(postId);
      else await chillies.takeBack(postId);
      const [counts, mine] = await Promise.all([
        chillies.counts([postId]),
        chillies.mine([postId]),
      ]);
      return {
        postId,
        chillies: counts.get(postId) ?? 0,
        gaveChilli: mine.has(postId),
      };
    },
    async weekPosts(weekId: string) {
      if (!(await members.isMember())) return { member: false, posts: [] };
      const list = newestFirst(await posts.listForWeek(weekId));
      const ids = list.map((p) => p.id);
      const [named, counts, mine, said] = await Promise.all([
        names.namesFor([...new Set(list.map((p) => p.authorId))]),
        chillies.counts(ids),
        chillies.mine(ids),
        replies.forPosts(ids),
      ]);
      return {
        member: true,
        posts: list.map((post) => ({
          id: post.id,
          author: authorName(named.get(post.authorId)),
          mine: post.authorId === actorId,
          caption: post.caption,
          createdAt: post.createdAt,
          chillies: counts.get(post.id) ?? 0,
          gaveChilli: mine.has(post.id),
          replies: said
            .filter((r) => r.postId === post.id)
            .map(({ postId: _postId, ...reply }) => reply),
        })),
      };
    },
  };
}
